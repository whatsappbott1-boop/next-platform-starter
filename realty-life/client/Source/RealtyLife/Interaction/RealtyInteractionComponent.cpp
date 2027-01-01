#include "Interaction/RealtyInteractionComponent.h"

#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Engine/HitResult.h"
#include "Engine/OverlapResult.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "Interaction/RealtyInteractable.h"
#include "World/ApartmentLayout.h"

URealtyInteractionComponent::URealtyInteractionComponent()
	: ReachDistance(RealtyLife::FAgent::ReachDistance)
{
	PrimaryComponentTick.bCanEverTick = true;
	PrimaryComponentTick.TickInterval = 0.1f;
}

void URealtyInteractionComponent::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);

	const APawn* Pawn = GetOwner<APawn>();
	Focused = Pawn && Pawn->IsLocallyControlled() ? FindBestTarget() : nullptr;
}

void URealtyInteractionComponent::Interact()
{
	// Focus is only refreshed a few times a second, so look again before acting on it.
	Focused = FindBestTarget();
	if (AActor* Target = Focused.Get())
	{
		IRealtyInteractable::Execute_Interact(Target, GetOwner<APawn>());
	}
}

FText URealtyInteractionComponent::GetPrompt() const
{
	const AActor* Target = Focused.Get();
	return Target ? IRealtyInteractable::Execute_GetInteractionPrompt(Target) : FText::GetEmpty();
}

AActor* URealtyInteractionComponent::FindBestTarget() const
{
	const APawn* Pawn = GetOwner<APawn>();
	const UWorld* World = GetWorld();
	if (!Pawn || !World)
	{
		return nullptr;
	}

	FVector ViewLocation;
	FRotator ViewRotation;
	Pawn->GetActorEyesViewPoint(ViewLocation, ViewRotation);
	const FVector ViewDirection = FRotator(0.0, ViewRotation.Yaw, 0.0).Vector();
	const FVector PawnLocation = Pawn->GetActorLocation();

	FCollisionQueryParams Params;
	Params.AddIgnoredActor(Pawn);
	TArray<FOverlapResult> Overlaps;
	World->OverlapMultiByObjectType(Overlaps, PawnLocation, FQuat::Identity, FCollisionObjectQueryParams(ECC_WorldDynamic),
		FCollisionShape::MakeSphere(ReachDistance), Params);

	AActor* Best = nullptr;
	double BestScore = -MAX_dbl;
	for (const FOverlapResult& Overlap : Overlaps)
	{
		AActor* Candidate = Overlap.GetActor();
		if (!Candidate || Candidate == Best || !Candidate->Implements<URealtyInteractable>() ||
			!IRealtyInteractable::Execute_CanInteract(Candidate, Pawn))
		{
			continue;
		}

		const FVector Location = IRealtyInteractable::Execute_GetInteractionLocation(Candidate);
		const FVector Offset = Location - PawnLocation;
		const double Distance = Offset.Size2D();
		const double Facing = FVector::DotProduct(ViewDirection, Offset.GetSafeNormal2D());
		if (Distance > ReachDistance || Facing < MinFacing)
		{
			continue;
		}

		// Looking straight at something matters more than standing close to it.
		const double Score = Facing - 0.5 * Distance / ReachDistance;
		if (Score > BestScore && IsInSight(ViewLocation, *Candidate, Location))
		{
			Best = Candidate;
			BestScore = Score;
		}
	}
	return Best;
}

bool URealtyInteractionComponent::IsInSight(const FVector& ViewLocation, const AActor& Target, const FVector& TargetLocation) const
{
	FCollisionQueryParams Params;
	Params.AddIgnoredActor(GetOwner());
	Params.AddIgnoredActor(&Target);
	FHitResult Hit;
	return !GetWorld()->LineTraceSingleByChannel(Hit, ViewLocation, TargetLocation, ECC_Visibility, Params);
}
