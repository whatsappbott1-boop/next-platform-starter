#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Interaction/RealtyInteractable.h"
#include "RealtyRoomLight.generated.h"

class UPointLightComponent;
class UStaticMeshComponent;

/** A wall switch and the lamp it controls. The actor sits at the switch. */
UCLASS()
class ARealtyRoomLight : public AActor, public IRealtyInteractable
{
	GENERATED_BODY()

public:
	ARealtyRoomLight();

	void SetLampLocation(const FVector& WorldLocation);

	virtual bool CanInteract_Implementation(const APawn* User) const override;
	virtual FText GetInteractionPrompt_Implementation() const override;
	virtual FVector GetInteractionLocation_Implementation() const override;
	virtual void Interact_Implementation(APawn* User) override;

private:
	UPROPERTY(VisibleAnywhere, Category = "Light")
	TObjectPtr<UStaticMeshComponent> Switch;

	UPROPERTY(VisibleAnywhere, Category = "Light")
	TObjectPtr<UPointLightComponent> Lamp;
};
