#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "RealtyPlayerController.generated.h"

class URealtyApiClient;
class URealtyHudWidget;
class URealtyLoginWidget;

/** Shows the login screen until the player is signed in, then hands control to their character. */
UCLASS()
class ARealtyPlayerController : public APlayerController
{
	GENERATED_BODY()

protected:
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void OnPossess(APawn* InPawn) override;

private:
	URealtyApiClient* GetApiClient() const;
	void HandleProfileChanged();
	void ShowLogin();
	void ShowGame();
	void ApplyProfileToPawn();

	UPROPERTY(Transient)
	TObjectPtr<URealtyLoginWidget> LoginWidget;

	UPROPERTY(Transient)
	TObjectPtr<URealtyHudWidget> HudWidget;
};
