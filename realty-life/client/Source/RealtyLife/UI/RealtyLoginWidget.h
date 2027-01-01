#pragma once

#include "Blueprint/UserWidget.h"
#include "CoreMinimal.h"
#include "RealtyLoginWidget.generated.h"

class UButton;
class UEditableTextBox;
class UTextBlock;
class URealtyApiClient;
struct FRealtyApiError;

/** Sign in, or create an account. */
UCLASS()
class URealtyLoginWidget : public UUserWidget
{
	GENERATED_BODY()

public:
	/** Clears the password and any message, ready for another attempt. */
	void Reset();

protected:
	virtual void NativeOnInitialized() override;

private:
	UFUNCTION()
	void HandleLoginClicked();

	UFUNCTION()
	void HandleRegisterClicked();

	void HandleCompleted(const FRealtyApiError* Error);
	void SetBusy(bool bBusy);
	URealtyApiClient& GetApiClient() const;

	UPROPERTY(Transient)
	TObjectPtr<UEditableTextBox> EmailBox;

	UPROPERTY(Transient)
	TObjectPtr<UEditableTextBox> PasswordBox;

	/** Used only when creating an account. */
	UPROPERTY(Transient)
	TObjectPtr<UEditableTextBox> DisplayNameBox;

	UPROPERTY(Transient)
	TObjectPtr<UButton> LoginButton;

	UPROPERTY(Transient)
	TObjectPtr<UButton> RegisterButton;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> StatusText;
};
