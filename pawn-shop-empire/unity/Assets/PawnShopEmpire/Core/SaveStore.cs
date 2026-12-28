using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace PawnShopEmpire.Core
{
    /// <summary>
    /// Atomic local save with a checksum and one backup. The checksum detects corruption, not cheating: the backend is what makes currency trustworthy.
    /// </summary>
    public sealed class SaveStore
    {
        private readonly string _path;
        public SaveStore(string directory) { Directory.CreateDirectory(directory); _path = Path.Combine(directory, "save.json"); }

        public void Write(SaveData save)
        {
            string body = Json.Write(save);
            string tmp = _path + ".tmp";
            File.WriteAllText(tmp, Hash(body) + "\n" + body, new UTF8Encoding(false));
            if (File.Exists(_path)) File.Copy(_path, _path + ".bak", true);
            if (File.Exists(_path)) File.Delete(_path);
            File.Move(tmp, _path);
        }

        /// <summary>Main save, then backup, then an interrupted write; null when there is nothing usable.</summary>
        public SaveData Read()
        {
            return TryRead(_path) ?? TryRead(_path + ".tmp") ?? TryRead(_path + ".bak");
        }

        public void Delete()
        {
            foreach (string p in new[] { _path, _path + ".bak", _path + ".tmp" }) if (File.Exists(p)) File.Delete(p);
        }

        private static SaveData TryRead(string path)
        {
            try
            {
                if (!File.Exists(path)) return null;
                string text = File.ReadAllText(path);
                int nl = text.IndexOf('\n');
                if (nl != 64) return null;
                string body = text.Substring(nl + 1);
                if (Hash(body) != text.Substring(0, nl)) return null;
                SaveData save = Json.Read<SaveData>(body);
                return save != null && save.Ledger != null && save.Local != null ? save : null;
            }
            catch (Exception e) when (e is IOException || e is Newtonsoft.Json.JsonException || e is UnauthorizedAccessException) { return null; }
        }

        private static string Hash(string s)
        {
            using (SHA256 sha = SHA256.Create())
            {
                var sb = new StringBuilder(64);
                foreach (byte b in sha.ComputeHash(Encoding.UTF8.GetBytes(s))) sb.Append(b.ToString("x2"));
                return sb.ToString();
            }
        }
    }
}
