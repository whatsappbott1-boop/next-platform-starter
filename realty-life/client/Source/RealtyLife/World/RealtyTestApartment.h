#pragma once

#include <vector>

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "World/ApartmentLayout.h"
#include "RealtyTestApartment.generated.h"

class UDirectionalLightComponent;
class UStaticMesh;

/**
 * Builds the test flat from RealtyLife::MakeTestApartment() out of scaled cubes, then adds its doors and
 * lights. A grey box for proving movement and interaction; real interiors will be authored levels.
 */
UCLASS()
class ARealtyTestApartment : public AActor
{
	GENERATED_BODY()

public:
	ARealtyTestApartment();

	/** Where a player's feet go, in world space. */
	FVector GetPlayerStart() const;

protected:
	virtual void BeginPlay() override;

private:
	void BuildShell();
	void BuildFurniture();
	void SpawnDoors();
	void SpawnLights();

	/** Blocks added together share one material, which lets the renderer batch them. */
	void AddBlocks(const std::vector<RealtyLife::FBlock>& Blocks, const FLinearColor& Color);

	UPROPERTY()
	TObjectPtr<UStaticMesh> Cube;

	UPROPERTY(VisibleAnywhere, Category = "Apartment")
	TObjectPtr<UDirectionalLightComponent> Sun;
};
