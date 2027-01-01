#pragma once

#include "CoreMinimal.h"
#include "UObject/Interface.h"
#include "RealtyInteractable.generated.h"

class APawn;

UINTERFACE(MinimalAPI, BlueprintType)
class URealtyInteractable : public UInterface
{
	GENERATED_BODY()
};

/**
 * Anything a player can use: doors, switches, terminals, contracts. Implement it on an actor whose
 * collision is of object type WorldDynamic and URealtyInteractionComponent will find it. Call these
 * through IRealtyInteractable::Execute_*, so that Blueprint implementations work too.
 */
class IRealtyInteractable
{
	GENERATED_BODY()

public:
	UFUNCTION(BlueprintNativeEvent, BlueprintCallable, Category = "Interaction")
	bool CanInteract(const APawn* User) const;

	/** Short verb phrase for the interaction button, such as "Open". */
	UFUNCTION(BlueprintNativeEvent, BlueprintCallable, Category = "Interaction")
	FText GetInteractionPrompt() const;

	/** The point the player must be near and facing. */
	UFUNCTION(BlueprintNativeEvent, BlueprintCallable, Category = "Interaction")
	FVector GetInteractionLocation() const;

	UFUNCTION(BlueprintNativeEvent, BlueprintCallable, Category = "Interaction")
	void Interact(APawn* User);
};
