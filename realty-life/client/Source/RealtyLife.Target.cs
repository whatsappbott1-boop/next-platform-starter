using UnrealBuildTool;

public class RealtyLifeTarget : TargetRules
{
	public RealtyLifeTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.V6;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("RealtyLife");
	}
}
