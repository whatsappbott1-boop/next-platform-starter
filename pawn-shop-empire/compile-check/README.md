# Compile check

Type-checks the Unity code with plain `dotnet`, without a Unity licence. It needs the managed assemblies of the editor
version in `unity/ProjectSettings/ProjectVersion.txt`, laid out as follows, and never replaces a real import or build:

    $UNITY_REF/Managed/                  Editor/Data/Managed of the editor install
    $UNITY_REF/pk/<package>/package/     extracted packages (URP, uGUI, IAP, Addressables, ...)
    $GMA/source/plugin/Assets/GoogleMobileAds   the AdMob plugin source

    UNITY_REF=/path GMA=/path dotnet build compile-check/Editor
