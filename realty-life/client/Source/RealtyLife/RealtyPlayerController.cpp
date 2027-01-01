#include "RealtyPlayerController.h"

#include "Blueprint/UserWidget.h"
#include "Character/RealtyCharacter.h"
#include "Engine/GameInstance.h"
#include "Online/RealtyApiClient.h"
#include "UI/RealtyHudWidget.h"
#include "UI/RealtyLoginWidget.h"

void ARealtyPlayerController::BeginPlay()
{
	Super::BeginPlay();
	if (!IsLocalController())
	{
		return;
	}

	URealtyApiClient* Api = GetApiClient();
	Api->OnProfileChanged.AddUObject(this, &ARealtyPlayerController::HandleProfileChanged);
	Api->OnSignedOut.AddUObject(this, &ARealtyPlayerController::ShowLogin);

	LoginWidget = CreateWidget<URealtyLoginWidget>(this, URealtyLoginWidget::StaticClass());
	HudWidget = CreateWidget<URealtyHudWidget>(this, URealtyHudWidget::StaticClass());
	if (Api->IsSignedIn())
	{
		HandleProfileChanged();
	}
	else
	{
		ShowLogin();
	}
}

void ARealtyPlayerController::EndPlay(const EEndPlayReason::Type Reason)
{
	if (URealtyApiClient* Api = GetApiClient())
	{
		Api->OnProfileChanged.RemoveAll(this);
		Api->OnSignedOut.RemoveAll(this);
	}
	Super::EndPlay(Reason);
}

void ARealtyPlayerController::OnPossess(APawn* InPawn)
{
	Super::OnPossess(InPawn);
	ApplyProfileToPawn();
}

URealtyApiClient* ARealtyPlayerController::GetApiClient() const
{
	const UGameInstance* GameInstance = GetGameInstance();
	return GameInstance ? GameInstance->GetSubsystem<URealtyApiClient>() : nullptr;
}

void ARealtyPlayerController::HandleProfileChanged()
{
	ApplyProfileToPawn();
	if (!HudWidget->IsInViewport())
	{
		ShowGame();
	}
}

void ARealtyPlayerController::ShowLogin()
{
	HudWidget->RemoveFromParent();
	if (!LoginWidget->IsInViewport())
	{
		LoginWidget->AddToViewport();
	}
	LoginWidget->Reset();
	SetVirtualJoystickVisibility(false);
	SetShowMouseCursor(true);
	SetInputMode(FInputModeUIOnly());
}

void ARealtyPlayerController::ShowGame()
{
	LoginWidget->RemoveFromParent();
	HudWidget->AddToViewport();
	SetVirtualJoystickVisibility(true);
	SetShowMouseCursor(false);
#if PLATFORM_ANDROID || PLATFORM_IOS
	// The HUD buttons must keep receiving touches.
	SetInputMode(FInputModeGameAndUI());
#else
	SetInputMode(FInputModeGameOnly());
#endif
}

void ARealtyPlayerController::ApplyProfileToPawn()
{
	const URealtyApiClient* Api = GetApiClient();
	ARealtyCharacter* PlayerCharacter = GetPawn<ARealtyCharacter>();
	if (Api && Api->IsSignedIn() && PlayerCharacter)
	{
		const FRealtyPlayerProfile& Profile = Api->GetProfile().GetValue();
		PlayerCharacter->ApplyProfile(Profile, Api->GetOutfits().IndexOfByKey(Profile.Appearance.Outfit));
	}
}
