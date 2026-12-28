# Compile check

Type-checks the Unity code with plain `dotnet`, without a Unity licence. It never replaces a real import or build.

It needs the managed assemblies of the editor version in `unity/ProjectSettings/ProjectVersion.txt`, laid out like this:

    $UNITY_REF/Managed/            Editor/Data/Managed of the editor install
    $UNITY_REF/ScriptAssemblies/   compiled packages (URP, test runner): Library/ScriptAssemblies of any URP project of that version
    $UNITY_REF/pk/<package>/       extracted packages (Addressables, IAP, nunit, ...)
    $GMA/source/plugin/Assets/GoogleMobileAds   source of the AdMob plugin (github.com/googleads/googleads-mobile-unity)

    export UNITY_REF=/path GMA=/path
    compile-check/all.sh

| Project | Checks |
| --- | --- |
| `Game` | `Runtime/`, as editor, `-p:Player=UNITY_ANDROID`, `-p:Player=UNITY_IOS`, and `-p:Bare=1` without the ad and store packages |
| `Editor` | `Editor/`: project set-up, imports, scene and builds |
| `PlayTests` | `Tests/PlayMode` and `Tests/Setup` |
| `Addressables`, `AddressablesEditor`, `BuildPipeline`, `Iap`, `Ads` | the packages the game is compiled against, built from their source |

The assemblies belong to Unity and are not in this repository.
