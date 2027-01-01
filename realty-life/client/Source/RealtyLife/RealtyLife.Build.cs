using UnrealBuildTool;

public class RealtyLife : ModuleRules
{
	public RealtyLife(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateIncludePaths.Add(ModuleDirectory);

		PublicDependencyModuleNames.AddRange(new[]
		{
			"Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput", "DeveloperSettings", "UMG",
		});
		PrivateDependencyModuleNames.AddRange(new[] { "HTTP", "Json", "Slate", "SlateCore" });
	}
}
