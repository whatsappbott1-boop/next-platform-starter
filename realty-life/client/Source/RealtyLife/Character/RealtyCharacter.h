#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "RealtyCharacter.generated.h"

class UCameraComponent;
class UInputAction;
class UInputMappingContext;
class URealtyInteractionComponent;
class USpringArmComponent;
class UStaticMeshComponent;
struct FInputActionValue;
struct FRealtyPlayerProfile;

/**
 * The player. Third person for exploring, first person for walking through interiors. Works with
 * keyboard and mouse, a gamepad, and the on-screen sticks, which act as a gamepad.
 */
UCLASS()
class ARealtyCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	ARealtyCharacter();

	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

	/** Applies the look and the camera settings saved with the player's profile. */
	void ApplyProfile(const FRealtyPlayerProfile& Profile, int32 OutfitIndex);

	UFUNCTION(BlueprintCallable, Category = "Camera")
	void ToggleFirstPerson();

	UFUNCTION(BlueprintCallable, Category = "Movement")
	void ToggleRun();

	URealtyInteractionComponent* GetInteraction() const { return Interaction; }

protected:
	virtual void BeginPlay() override;

private:
	void CreateInput();
	void Move(const FInputActionValue& Value);
	void LookWithMouse(const FInputActionValue& Value);
	void LookWithStick(const FInputActionValue& Value);
	void AddLook(const FVector2D& Degrees);
	void UpdateView();

	UPROPERTY(VisibleAnywhere, Category = "Camera")
	TObjectPtr<USpringArmComponent> CameraBoom;

	UPROPERTY(VisibleAnywhere, Category = "Camera")
	TObjectPtr<UCameraComponent> Camera;

	UPROPERTY(VisibleAnywhere, Category = "Interaction")
	TObjectPtr<URealtyInteractionComponent> Interaction;

	/** Stand-in for a skeletal mesh. */
	UPROPERTY(VisibleAnywhere, Category = "Greybox")
	TObjectPtr<UStaticMeshComponent> Body;

	UPROPERTY(VisibleAnywhere, Category = "Greybox")
	TObjectPtr<UStaticMeshComponent> Head;

	UPROPERTY(EditDefaultsOnly, Category = "Movement", meta = (ClampMin = "0"))
	float WalkSpeed = 250.f;

	UPROPERTY(EditDefaultsOnly, Category = "Movement", meta = (ClampMin = "0"))
	float RunSpeed = 500.f;

	UPROPERTY(EditDefaultsOnly, Category = "Camera", meta = (ClampMin = "0"))
	float ThirdPersonDistance = 300.f;

	/** Degrees per unit of the mouse axis, which the engine has already scaled down, at 100% sensitivity. */
	UPROPERTY(EditDefaultsOnly, Category = "Camera", meta = (ClampMin = "0"))
	float MouseDegrees = 2.5f;

	/** Degrees per second with the stick held fully over, at 100% sensitivity. */
	UPROPERTY(EditDefaultsOnly, Category = "Camera", meta = (ClampMin = "0"))
	float StickDegreesPerSecond = 120.f;

	UPROPERTY(Transient)
	TObjectPtr<UInputMappingContext> InputMapping;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> MoveAction;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> MouseLookAction;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> StickLookAction;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> InteractAction;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> ToggleViewAction;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> ToggleRunAction;

	bool bFirstPerson = true;
	bool bRunning = false;
	float LookScale = 1.f;
	bool bInvertY = false;
};
