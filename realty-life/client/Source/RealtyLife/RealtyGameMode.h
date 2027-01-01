#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "RealtyGameMode.generated.h"

/** Puts the player in the test apartment, on whatever map is loaded. */
UCLASS()
class ARealtyGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	ARealtyGameMode();

	virtual void InitGame(const FString& MapName, const FString& Options, FString& ErrorMessage) override;
	virtual AActor* ChoosePlayerStart_Implementation(AController* Player) override;

private:
	UPROPERTY(Transient)
	TObjectPtr<AActor> ApartmentStart;
};
