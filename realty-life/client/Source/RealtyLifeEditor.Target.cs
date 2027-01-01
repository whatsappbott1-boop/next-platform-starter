using UnrealBuildTool;

public class RealtyLifeEditorTarget : TargetRules
{
	public RealtyLifeEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.V6;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("RealtyLife");
	}
}
