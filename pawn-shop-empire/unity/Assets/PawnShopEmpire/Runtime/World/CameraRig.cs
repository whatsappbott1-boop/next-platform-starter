using System.Collections.Generic;
using UnityEngine;

namespace PawnShopEmpire.World
{
    /// <summary>
    /// Fixed cameras with short blends between them. Every shot is composed for the part of the screen that no panel covers: the
    /// projection is shifted so that the shot's centre lands in the middle of that part, in portrait and landscape alike.
    /// </summary>
    [RequireComponent(typeof(Camera))]
    public sealed class CameraRig : MonoBehaviour
    {
        private const float BlendSeconds = 0.85f;

        [SerializeField] private BakedLight _light;
        private readonly Dictionary<string, CameraShot> _shots = new Dictionary<string, CameraShot>();
        private Camera _camera;
        private CameraShot _shot;
        private Vector3 _fromPos, _toPos, _pos;
        private Quaternion _fromRot, _toRot, _rot;
        private float _fromFov, _toFov, _fov, _blend = 1f, _zoom = 1f;
        private Vector4 _frame = new Vector4(0f, 0f, 1f, 1f), _frameNow = new Vector4(0f, 0f, 1f, 1f);
        private bool _portrait, _dirty = true;

        public Camera Camera { get { return _camera != null ? _camera : _camera = GetComponent<Camera>(); } }
        public string Current { get { return _shot?.Id; } }
        public bool Portrait { get { return _portrait; } }
        /// <summary>Less motion: every change of view is a cut.</summary>
        public bool Calm;
        public float Zoom { get { return _zoom; } set { _zoom = Mathf.Clamp(value, 1f, 3.2f); _dirty = true; } }

        public void Load(ShopLayout layout) { foreach (CameraShot s in layout.Cameras) _shots[s.Id] = s; }

        public void Show(string id, bool cut = false)
        {
            if (!_shots.TryGetValue(id, out CameraShot shot)) { Debug.LogError("No camera " + id); return; }
            if (_shot == shot && !cut) return;
            // From the street into the shop there is a wall in between, so that change is a cut.
            cut |= Calm || _shot == null || Outside(_shot.Id) != Outside(id) || (_shot.Id == "storage") != (id == "storage");
            _shot = shot;
            _zoom = 1f;
            Aim(cut);
            _light.Show(Outside(id) ? "street" : id, cut);
        }

        private static bool Outside(string id) { return id == "street" || id == "display_window"; }

        /// <summary>
        /// Moves a display view to the shelves that are really there, so that a shop with one cabinet does not show it from across the room.
        /// Half width and half height are what has to be visible around the middle; the eye is this far above it.
        /// </summary>
        public void Shelves(string id, bool portrait, Vector3 middle, Vector3 front, float halfWidth, float halfHeight, float above)
        {
            if (!_shots.TryGetValue(id, out CameraShot shot)) _shots[id] = shot = new CameraShot { Id = id, Landscape = new CameraPose(), Portrait = new CameraPose() };
            Closer(portrait ? shot.Portrait : shot.Landscape, middle, front, halfWidth, halfHeight, above, portrait ? 0.47f : 2f);
            if (_shot == shot && portrait == _portrait) Aim(false);
        }

        private static void Closer(CameraPose pose, Vector3 middle, Vector3 front, float halfWidth, float halfHeight, float above, float aspect)
        {
            const float comfortable = 0.45f; // tangent of half the view
            float need = Mathf.Max(halfWidth / aspect, halfHeight), away = Mathf.Clamp(need / comfortable, 1.9f, 6.5f), tan = need / away;
            pose.Position = new[] { middle.x + front.x * away, middle.y + above, middle.z + front.z * away };
            // The buttons at the bottom cover more than those at the top.
            pose.Look = new[] { middle.x, middle.y - 0.1f * need, middle.z };
            pose.Fov = 2f * Mathf.Atan(tan) * Mathf.Rad2Deg;
        }

        /// <summary>Left, top, right and bottom edge of the uncovered part of the screen, 0..1 from the top left.</summary>
        public void SetFrame(Vector4 frame) { _frame = frame; }

        private void Aim(bool cut)
        {
            CameraPose p = _portrait ? _shot.Portrait : _shot.Landscape;
            _toPos = p.Position.V(); _toRot = Quaternion.LookRotation(p.Look.V() - _toPos); _toFov = p.Fov;
            if (cut) { _pos = _toPos; _rot = _toRot; _fov = _toFov; _blend = 1f; _frameNow = _frame; }
            else { _fromPos = _pos; _fromRot = _rot; _fromFov = _fov; _blend = 0f; }
            _dirty = true;
        }

        private void LateUpdate()
        {
            if (_shot == null) return;
            bool portrait = Screen.height >= Screen.width;
            if (portrait != _portrait) { _portrait = portrait; Aim(true); }
            if (_blend < 1f)
            {
                _blend = Mathf.Min(1f, _blend + Time.unscaledDeltaTime / BlendSeconds);
                float k = _blend * _blend * (3f - 2f * _blend);
                _pos = Vector3.Lerp(_fromPos, _toPos, k); _rot = Quaternion.Slerp(_fromRot, _toRot, k); _fov = Mathf.Lerp(_fromFov, _toFov, k);
                _dirty = true;
            }
            if ((_frameNow - _frame).sqrMagnitude > 1e-7f)
            {
                _frameNow = Calm ? _frame : Vector4.MoveTowards(_frameNow, _frame, Time.unscaledDeltaTime * Mathf.Max(0.4f, 5f * (_frameNow - _frame).magnitude));
                _dirty = true;
            }
            if (!_dirty && _aspect == Camera.aspect) return;
            _dirty = false;
            Apply();
        }

        private float _aspect;

        private void Apply()
        {
            _aspect = Camera.aspect;
            transform.SetPositionAndRotation(_pos, _rot);
            float authored = Current == "negotiation" || Current == "inspection" ? 1.2f : _portrait ? 0.47f : 2f;
            // Level of detail and culling distances go by this value.
            Camera.fieldOfView = _fov;
            Camera.projectionMatrix = Projection(_fov, _aspect, _frameNow, authored, _zoom, Camera.nearClipPlane, Camera.farClipPlane);
        }

        /// <summary>
        /// Perspective whose vertical field of view fills the frame instead of the screen. When the frame is narrower than the shot was
        /// composed for, the view widens so that nothing at the sides is lost.
        /// </summary>
        public static Matrix4x4 Projection(float fov, float aspect, Vector4 frame, float authoredAspect, float zoom, float near, float far)
        {
            float height = Mathf.Max(0.1f, frame.w - frame.y), width = Mathf.Max(0.1f, frame.z - frame.x);
            float wide = authoredAspect / (aspect * width / height);
            // Full-screen shots only give way halfway: a 4:3 tablet sees a little less at the sides and a little more above.
            wide = authoredAspect == 1.2f ? Mathf.Max(1f, wide) : Mathf.Clamp(Mathf.Sqrt(wide), 0.92f, 1.3f);
            float half = Mathf.Tan(fov * 0.5f * Mathf.Deg2Rad) * wide / height / zoom;
            Matrix4x4 m = Matrix4x4.Perspective(2f * Mathf.Atan(half) * Mathf.Rad2Deg, aspect, near, far);
            m.m02 = -(frame.x + frame.z - 1f);
            m.m12 = -(1f - frame.y - frame.w);
            return m;
        }
    }
}
