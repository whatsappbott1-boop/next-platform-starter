#pragma once

#include "Blueprint/UserWidget.h"
#include "CoreMinimal.h"
#include "RealtyHudWidget.generated.h"

class ARealtyCharacter;
class UButton;
class UTextBlock;
class URealtyApiClient;
struct FRealtyApiError;

/** In-game overlay: who is playing, the interaction button, and the touch equivalents of keys. */
UCLASS()
class URealtyHudWidget : public UUserWidget
{
	GENERATED_BODY()

protected:
	virtual void NativeOnInitialized() override;
	virtual void NativeTick(const FGeometry& MyGeometry, float InDeltaTime) override;

private:
	UFUNCTION()
	void HandleInteractClicked();

	UFUNCTION()
	void HandleViewClicked();

	UFUNCTION()
	void HandleRunClicked();

	UFUNCTION()
	void HandleOutfitClicked();

	UFUNCTION()
	void HandleSignOutClicked();

	void HandleOutfitSaved(const FRealtyApiError* Error);
	ARealtyCharacter* GetPlayerCharacter() const;
	URealtyApiClient& GetApiClient() const;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> NameText;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> StatusText;

	UPROPERTY(Transient)
	TObjectPtr<UButton> InteractButton;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> InteractLabel;

	UPROPERTY(Transient)
	TObjectPtr<UButton> OutfitButton;
};
