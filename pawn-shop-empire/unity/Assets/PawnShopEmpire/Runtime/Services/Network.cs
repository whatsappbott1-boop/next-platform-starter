using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using PawnShopEmpire.Core;
using UnityEngine;
using UnityEngine.Networking;

namespace PawnShopEmpire.Services
{
    public sealed class UnityHttp : IHttp
    {
        private const int TimeoutSeconds = 20;
        private readonly string _base;
        /// <summary>Whether the last request got an answer.</summary>
        public bool Reachable { get; private set; }

        public UnityHttp(string baseUrl) { _base = baseUrl == null ? "" : baseUrl.TrimEnd('/'); }

        public Task<HttpReply> Send(string method, string path, string json, string bearer)
        {
            var done = new TaskCompletionSource<HttpReply>();
            if (_base.Length == 0) { done.SetResult(new HttpReply { Status = 0 }); return done.Task; }
            var r = new UnityWebRequest(_base + path, method) { downloadHandler = new DownloadHandlerBuffer(), timeout = TimeoutSeconds };
            if (json != null)
            {
                r.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(json));
                r.SetRequestHeader("Content-Type", "application/json");
            }
            if (bearer != null) r.SetRequestHeader("Authorization", "Bearer " + bearer);
            r.SendWebRequest().completed += _ =>
            {
                var reply = new HttpReply { Status = r.result == UnityWebRequest.Result.ConnectionError ? 0 : (int)r.responseCode, Body = r.downloadHandler.text };
                Reachable = reply.Status != 0;
                r.Dispose();
                done.SetResult(reply);
            };
            return done.Task;
        }
    }

    /// <summary>Account credentials in the app's private folder. They only unlock this player's own game account.</summary>
    public sealed class CredentialFile : ICredentialStore
    {
        private readonly string _path;
        public CredentialFile(string directory) { _path = Path.Combine(directory, "account.json"); }

        public Credentials Load()
        {
            try { return File.Exists(_path) ? Json.Read<Credentials>(File.ReadAllText(_path)) : null; }
            catch (Exception e) { Debug.LogWarning("Unreadable account file: " + e.Message); return null; }
        }

        public void Save(Credentials c)
        {
            string tmp = _path + ".tmp";
            File.WriteAllText(tmp, Json.Write(c));
            if (File.Exists(_path)) File.Replace(tmp, _path, null); else File.Move(tmp, _path);
        }

        public void Clear() { if (File.Exists(_path)) File.Delete(_path); }
    }

}
