using System.Collections.Generic;
using UnityEngine;

namespace PawnShopEmpire.Services
{
    /// <summary>Cross-fading music, a room ambience and a small pool of effect voices.</summary>
    public sealed class AudioService : MonoBehaviour
    {
        private const float MusicVolume = 0.42f, AmbienceVolume = 0.35f;
        private readonly Dictionary<string, AudioClip> _clips = new Dictionary<string, AudioClip>();
        private AudioSource[] _voices;
        private AudioSource _musicA, _musicB, _ambience;
        private string _track;
        private int _next;
        private bool _music = true, _sound = true;

        public void Init(SoundBank bank)
        {
            foreach (AudioClip c in bank.Clips) if (c != null) _clips[c.name] = c;
            _voices = new AudioSource[8];
            for (int i = 0; i < _voices.Length; i++) _voices[i] = Source(false);
            _musicA = Source(true); _musicB = Source(true); _ambience = Source(true);
            if (_clips.TryGetValue("ambience_shop", out AudioClip room)) { _ambience.clip = room; _ambience.volume = 0f; _ambience.Play(); }
        }

        private AudioSource Source(bool loop)
        {
            AudioSource s = gameObject.AddComponent<AudioSource>();
            s.playOnAwake = false; s.loop = loop; s.spatialBlend = 0f;
            return s;
        }

        public void Configure(bool music, bool sound) { _music = music; _sound = sound; }

        public void Play(string name)
        {
            if (!_sound) return;
            if (!_clips.TryGetValue(name, out AudioClip clip)) { Debug.LogError("No sound " + name); return; }
            AudioSource v = _voices[_next++ % _voices.Length];
            v.clip = clip;
            v.volume = name.StartsWith("step_") ? 0.3f : name.StartsWith("voice_") ? 0.8f : 0.7f;
            v.pitch = name.StartsWith("step_") || name.StartsWith("ui_") ? Random.Range(0.96f, 1.04f) : 1f;
            v.Play();
        }

        public void Music(string track)
        {
            if (_track == track) return;
            _track = track;
            if (!_clips.TryGetValue(track, out AudioClip clip)) { Debug.LogError("No music " + track); return; }
            (_musicA, _musicB) = (_musicB, _musicA);
            _musicA.clip = clip;
            _musicA.volume = 0f;
            _musicA.Play();
        }

        private void Update()
        {
            if (_musicA == null) return;
            float step = Time.unscaledDeltaTime * 0.5f;
            _musicA.volume = Mathf.MoveTowards(_musicA.volume, _music ? MusicVolume : 0f, step);
            _musicB.volume = Mathf.MoveTowards(_musicB.volume, 0f, step);
            if (_musicB.volume <= 0f && _musicB.isPlaying) _musicB.Stop();
            _ambience.volume = Mathf.MoveTowards(_ambience.volume, _sound && _track == "music_shop" ? AmbienceVolume : 0f, step);
        }
    }
}
