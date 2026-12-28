using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;

namespace PawnShopEmpire.World
{
    /// <summary>
    /// One customer in the shop. This object is moved; the model hangs below it, because the clips also key the model's own root.
    /// Body clips are cross-faded in a small playable graph, the face is driven by blend shapes on top.
    /// </summary>
    public sealed class CustomerView : MonoBehaviour
    {
        private readonly Dictionary<string, int> _index = new Dictionary<string, int>();
        private readonly Dictionary<string, int[]> _shapes = new Dictionary<string, int[]>();
        private readonly Dictionary<string, float> _face = new Dictionary<string, float>(), _faceTarget = new Dictionary<string, float>();
        private CharacterClips _clips;
        private PlayableGraph _graph;
        private AnimationMixerPlayable _mixer;
        private AnimationClipPlayable[] _playables;
        private float[] _weights;
        private int _current = -1;
        private string _rest = "idle";
        private float _fade = 0.22f, _onceLeft = -1f, _talkUntil, _nextBlink, _blink, _moodUntil;

        public GameObject Model { get; private set; }
        public Transform Hand { get { return _clips.Hand != null ? _clips.Hand : transform; } }
        /// <summary>Set by an impatient tap: the walk to the counter speeds up.</summary>
        public bool Hurry;
        public Action<string> Sound;

        public void Dress(GameObject model)
        {
            Model = model;
            model.transform.SetParent(transform, false);
            _clips = model.GetComponent<CharacterClips>();
            _graph = PlayableGraph.Create(model.name);
            _graph.SetTimeUpdateMode(DirectorUpdateMode.GameTime);
            _mixer = AnimationMixerPlayable.Create(_graph, _clips.Clips.Length);
            _playables = new AnimationClipPlayable[_clips.Clips.Length];
            _weights = new float[_clips.Clips.Length];
            _index.Clear();
            for (int i = 0; i < _clips.Clips.Length; i++)
            {
                _playables[i] = AnimationClipPlayable.Create(_graph, _clips.Clips[i].Clip);
                _playables[i].SetApplyFootIK(false);
                _graph.Connect(_playables[i], 0, _mixer, i);
                _index[_clips.Clips[i].Name] = i;
            }
            AnimationPlayableOutput.Create(_graph, "body", _clips.Animator).SetSourcePlayable(_mixer);
            _graph.Play();
            _shapes.Clear();
            for (int f = 0; f < _clips.Faces.Length; f++)
            {
                Mesh m = _clips.Faces[f].sharedMesh;
                for (int i = 0; i < m.blendShapeCount; i++)
                {
                    string name = m.GetBlendShapeName(i);
                    name = name.Substring(name.LastIndexOf('.') + 1);
                    if (!_shapes.TryGetValue(name, out int[] at)) { at = new int[_clips.Faces.Length]; for (int k = 0; k < at.Length; k++) at[k] = -1; _shapes[name] = at; }
                    at[f] = i;
                }
            }
            _face.Clear(); _faceTarget.Clear();
            _current = -1; _onceLeft = -1f; _rest = "idle";
            Loop("idle", 0f);
        }

        /// <summary>Hands the model back so that the pool can reuse it.</summary>
        public GameObject Undress()
        {
            if (_graph.IsValid()) _graph.Destroy();
            GameObject m = Model;
            Model = null;
            return m;
        }

        private void OnDestroy() { if (_graph.IsValid()) _graph.Destroy(); }

        // ---------------------------------------------------------------- body

        /// <summary>Changes the loop the body returns to after gestures.</summary>
        public void Loop(string clip, float fade = 0.25f) { _rest = clip; _onceLeft = -1f; Fade(clip, fade); }

        /// <summary>Plays a gesture once and returns its length in seconds.</summary>
        public float Once(string clip, float fade = 0.18f)
        {
            Fade(clip, fade);
            float length = _index.TryGetValue(clip, out int i) ? _clips.Clips[i].Clip.length : 0f;
            _onceLeft = Mathf.Max(0.05f, length - 0.25f);
            return length;
        }

        private void Fade(string clip, float seconds)
        {
            if (!_index.TryGetValue(clip, out int i)) { Debug.LogError("No clip " + clip); return; }
            _fade = seconds;
            if (_current == i && _clips.Clips[i].Loop) return;
            _current = i;
            _playables[i].SetTime(0);
            _playables[i].SetSpeed(1);
            if (seconds <= 0f) for (int k = 0; k < _weights.Length; k++) _weights[k] = k == i ? 1f : 0f;
        }

        private void Update()
        {
            if (Model == null) return;
            float dt = Time.deltaTime;
            if (_onceLeft > 0f && (_onceLeft -= dt) <= 0f) Fade(_rest, 0.3f);
            float sum = 0f, step = _fade <= 0f ? 1f : dt / _fade;
            for (int i = 0; i < _weights.Length; i++)
            {
                _weights[i] = Mathf.MoveTowards(_weights[i], i == _current ? 1f : 0f, step);
                sum += _weights[i];
            }
            for (int i = 0; i < _weights.Length; i++) _mixer.SetInputWeight(i, sum > 0f ? _weights[i] / sum : 0f);
        }

        // ---------------------------------------------------------------- face

        public void Talk(float seconds) { _talkUntil = Time.time + seconds; }

        /// <summary>Holds an expression for a while; null relaxes the face.</summary>
        public void Mood(string expression, float strength = 0.75f, float seconds = 3f)
        {
            _faceTarget.Clear();
            if (expression != null) _faceTarget[expression] = strength;
            _moodUntil = Time.time + seconds;
        }

        private void LateUpdate()
        {
            if (Model == null) return;
            float t = Time.time;
            if (t > _moodUntil) _faceTarget.Clear();
            if (t > _nextBlink) { _blink = 1f; _nextBlink = t + UnityEngine.Random.Range(2.2f, 5.5f); }
            _blink = Mathf.MoveTowards(_blink, 0f, Time.deltaTime * 6.5f);
            bool talking = t < _talkUntil;
            foreach (KeyValuePair<string, int[]> s in _shapes)
            {
                _faceTarget.TryGetValue(s.Key, out float want);
                _face.TryGetValue(s.Key, out float now);
                if (s.Key == "blink") now = Mathf.Sin(_blink * Mathf.PI);
                else if (talking && s.Key == "talk") now = Mathf.Lerp(now, 0.15f + 0.65f * Mathf.PerlinNoise(t * 7.5f, 0.3f), 0.5f);
                else if (talking && s.Key == "talk_round") now = Mathf.Lerp(now, 0.5f * Mathf.PerlinNoise(0.7f, t * 5.5f), 0.4f);
                else now = Mathf.MoveTowards(now, want, Time.deltaTime * 4f);
                _face[s.Key] = now;
                for (int f = 0; f < s.Value.Length; f++) if (s.Value[f] >= 0) _clips.Faces[f].SetBlendShapeWeight(s.Value[f], now * 100f);
            }
        }

        // ---------------------------------------------------------------- walking

        public IEnumerator Walk(Vector3[] path, Action<int> passed = null)
        {
            Loop("walk", 0.2f);
            int walk = _index["walk"];
            float stride = _clips.Clips[walk].Clip.length * _clips.WalkSpeed * 0.5f, sinceStep = 0f;
            int foot = 0;
            for (int i = 1; i < path.Length; i++)
            {
                while (true)
                {
                    float speed = _clips.WalkSpeed * (Hurry ? 2.3f : 1.2f);
                    _playables[walk].SetSpeed(speed / _clips.WalkSpeed);
                    Vector3 to = path[i] - transform.position;
                    to.y = 0f;
                    // Turning around comes before walking, otherwise the feet would slide sideways.
                    float turned = to.sqrMagnitude > 1e-6f ? 1f - Quaternion.Angle(transform.rotation, Quaternion.LookRotation(to)) / 110f : 1f;
                    float step = speed * Time.deltaTime * Mathf.Clamp(turned, 0.12f, 1f);
                    // Corners are cut a little so that the body turns while walking and not on the spot.
                    if (to.magnitude <= Mathf.Max(step, i < path.Length - 1 ? 0.35f : 0.02f)) break;
                    Quaternion heading = Quaternion.LookRotation(to);
                    transform.rotation = Quaternion.RotateTowards(transform.rotation, heading, 260f * Time.deltaTime * (Hurry ? 2f : 1f));
                    transform.position += to.normalized * step;
                    if ((sinceStep += step) > stride) { sinceStep = 0f; Sound?.Invoke("step_" + (foot++ % 3 + 1)); }
                    yield return null;
                }
                passed?.Invoke(i);
            }
            transform.position = path[path.Length - 1];
        }

        public IEnumerator Turn(Quaternion to, float seconds)
        {
            Loop("idle", 0.25f);
            Quaternion from = transform.rotation;
            for (float t = 0f; t < 1f; t += Time.deltaTime / seconds) { transform.rotation = Quaternion.Slerp(from, to, Mathf.SmoothStep(0f, 1f, t)); yield return null; }
            transform.rotation = to;
        }
    }
}
