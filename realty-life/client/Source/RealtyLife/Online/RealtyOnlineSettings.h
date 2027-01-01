#pragma once

#include "CoreMinimal.h"
#include "Engine/DeveloperSettings.h"
#include "RealtyOnlineSettings.generated.h"

/** Project Settings > Game > Online. Stored in DefaultGame.ini. */
UCLASS(Config = Game, DefaultConfig, meta = (DisplayName = "Online"))
class URealtyOnlineSettings : public UDeveloperSettings
{
	GENERATED_BODY()

public:
	/** Scheme, host and port of the backend, without a trailing slash. */
	UPROPERTY(Config, EditAnywhere, Category = "Backend")
	FString ApiBaseUrl;

	UPROPERTY(Config, EditAnywhere, Category = "Backend", meta = (ClampMin = "1"))
	float RequestTimeoutSeconds = 15.f;
};
