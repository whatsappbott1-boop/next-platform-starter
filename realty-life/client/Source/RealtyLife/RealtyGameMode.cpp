#include "RealtyGameMode.h"

#include "Character/RealtyCharacter.h"
#include "Engine/World.h"
#include "GameFramework/PlayerStart.h"
#include "RealtyPlayerController.h"
#include "World/ApartmentLayout.h"
#include "World/RealtyTestApartment.h"

ARealtyGameMode::ARealtyGameMode()
{
	DefaultPawnClass = ARealtyCharacter::StaticClass();
	PlayerControllerClass = ARealtyPlayerController::StaticClass();
}

void ARealtyGameMode::InitGame(const FString& MapName, const FString& Options, FString& ErrorMessage)
{
	Super::InitGame(MapName, Options, ErrorMessage);

	const ARealtyTestApartment* Apartment = GetWorld()->SpawnActor<ARealtyTestApartment>();
	if (!Apartment)
	{
		ErrorMessage = TEXT("The test apartment could not be created.");
		return;
	}
	const FVector Location = Apartment->GetPlayerStart() + FVector(0.0, 0.0, RealtyLife::FAgent::HalfHeight + 2.0);
	// Facing the living room door.
	ApartmentStart = GetWorld()->SpawnActor<APlayerStart>(Location, FRotator(0.0, 90.0, 0.0));
}

AActor* ARealtyGameMode::ChoosePlayerStart_Implementation(AController* Player)
{
	return ApartmentStart ? ApartmentStart.Get() : Super::ChoosePlayerStart_Implementation(Player);
}
