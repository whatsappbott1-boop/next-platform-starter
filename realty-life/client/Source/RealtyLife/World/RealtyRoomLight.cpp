#include "World/RealtyRoomLight.h"

#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "World/RealtyGreybox.h"

#define LOCTEXT_NAMESPACE "RealtyRoomLight"

ARealtyRoomLight::ARealtyRoomLight()
{
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));

	Switch = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Switch"));
	Switch->SetupAttachment(RootComponent);
	Switch->SetStaticMesh(RealtyGreybox::FindCube());
	Switch->SetRelativeScale3D(FVector(0.08));
	// Found by interaction queries, but never gets in the way.
	Switch->SetCollisionProfileName(TEXT("OverlapAllDynamic"));

	Lamp = CreateDefaultSubobject<UPointLightComponent>(TEXT("Lamp"));
	Lamp->SetupAttachment(RootComponent);
	Lamp->SetMobility(EComponentMobility::Movable);
	Lamp->SetIntensityUnits(ELightUnits::Lumens);
	Lamp->SetIntensity(1500.f);
	Lamp->SetAttenuationRadius(600.f);
	// Shadows from several movable point lights are too expensive for phones.
	Lamp->SetCastShadows(false);
}

void ARealtyRoomLight::SetLampLocation(const FVector& WorldLocation)
{
	Lamp->SetWorldLocation(WorldLocation);
}

bool ARealtyRoomLight::CanInteract_Implementation(const APawn* User) const
{
	return true;
}

FText ARealtyRoomLight::GetInteractionPrompt_Implementation() const
{
	return Lamp->IsVisible() ? LOCTEXT("TurnOff", "Turn light off") : LOCTEXT("TurnOn", "Turn light on");
}

FVector ARealtyRoomLight::GetInteractionLocation_Implementation() const
{
	return GetActorLocation();
}

void ARealtyRoomLight::Interact_Implementation(APawn* User)
{
	Lamp->SetVisibility(!Lamp->IsVisible());
}

#undef LOCTEXT_NAMESPACE
