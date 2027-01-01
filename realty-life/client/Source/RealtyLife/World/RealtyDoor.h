#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Interaction/RealtyInteractable.h"
#include "RealtyDoor.generated.h"

class UStaticMeshComponent;

/**
 * Hinged door. The actor sits at the bottom of the hinge with the closed leaf along its +X axis.
 * It opens away from whoever uses it, so it never swings into them.
 */
UCLASS()
class ARealtyDoor : public AActor, public IRealtyInteractable
{
	GENERATED_BODY()

public:
	ARealtyDoor();

	void SetLeafSize(float Width, float Height);

	virtual void Tick(float DeltaSeconds) override;

	virtual bool CanInteract_Implementation(const APawn* User) const override;
	virtual FText GetInteractionPrompt_Implementation() const override;
	virtual FVector GetInteractionLocation_Implementation() const override;
	virtual void Interact_Implementation(APawn* User) override;

protected:
	virtual void BeginPlay() override;

private:
	bool IsOpen() const { return TargetYaw != 0.f; }
	bool IsDoorwayClear() const;
	void SetMoving(bool bMoving);

	UPROPERTY(VisibleAnywhere, Category = "Door")
	TObjectPtr<USceneComponent> Hinge;

	UPROPERTY(VisibleAnywhere, Category = "Door")
	TObjectPtr<UStaticMeshComponent> Leaf;

	UPROPERTY(EditAnywhere, Category = "Door", meta = (ClampMin = "0", ClampMax = "170"))
	float OpenAngle = 90.f;

	UPROPERTY(EditAnywhere, Category = "Door", meta = (ClampMin = "1"))
	float DegreesPerSecond = 180.f;

	FVector2D LeafSize = FVector2D(90.0, 205.0);
	float TargetYaw = 0.f;
};
