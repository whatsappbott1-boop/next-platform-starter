#pragma once

#include "Components/ActorComponent.h"
#include "CoreMinimal.h"
#include "RealtyInteractionComponent.generated.h"

/**
 * Gives a player pawn the ability to use IRealtyInteractable actors. Keeps track of the one the player is
 * looking at; Interact() is the only way anything gets used, which makes it the place to validate
 * requests once a server is involved.
 */
UCLASS(ClassGroup = (RealtyLife), meta = (BlueprintSpawnableComponent))
class URealtyInteractionComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	URealtyInteractionComponent();

	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/** Uses the focused object, if it can still be used. */
	UFUNCTION(BlueprintCallable, Category = "Interaction")
	void Interact();

	/** Prompt of the focused object; empty when there is none. */
	UFUNCTION(BlueprintPure, Category = "Interaction")
	FText GetPrompt() const;

private:
	AActor* FindBestTarget() const;
	bool IsInSight(const FVector& ViewLocation, const AActor& Target, const FVector& TargetLocation) const;

	UPROPERTY(EditDefaultsOnly, Category = "Interaction", meta = (ClampMin = "0"))
	float ReachDistance;

	/** Cosine of the widest horizontal angle between the view direction and a usable object. */
	UPROPERTY(EditDefaultsOnly, Category = "Interaction", meta = (ClampMin = "-1", ClampMax = "1"))
	float MinFacing = 0.5f;

	UPROPERTY(Transient)
	TWeakObjectPtr<AActor> Focused;
};
