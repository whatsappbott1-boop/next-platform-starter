#include "World/RealtyDoor.h"

#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "World/ApartmentLayout.h"
#include "World/RealtyGreybox.h"

#define LOCTEXT_NAMESPACE "RealtyDoor"

ARealtyDoor::ARealtyDoor()
{
	PrimaryActorTick.bCanEverTick = true;
	PrimaryActorTick.bStartWithTickEnabled = false;

	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Hinge = CreateDefaultSubobject<USceneComponent>(TEXT("Hinge"));
	Hinge->SetupAttachment(RootComponent);

	Leaf = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Leaf"));
	Leaf->SetupAttachment(Hinge);
	Leaf->SetStaticMesh(RealtyGreybox::FindCube());
	Leaf->SetCollisionProfileName(TEXT("BlockAllDynamic"));
	SetLeafSize(LeafSize.X, LeafSize.Y);
}

void ARealtyDoor::SetLeafSize(float Width, float Height)
{
	LeafSize = FVector2D(Width, Height);
	Leaf->SetRelativeLocation(FVector(Width / 2.f, 0.f, Height / 2.f));
	Leaf->SetRelativeScale3D(FVector(Width, RealtyLife::DoorLeafThickness, Height) / 100.0);
}

void ARealtyDoor::BeginPlay()
{
	Super::BeginPlay();
	RealtyGreybox::Paint(*Leaf, FLinearColor(0.35f, 0.2f, 0.1f));
}

void ARealtyDoor::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	FRotator Rotation = Hinge->GetRelativeRotation();
	Rotation.Yaw = FMath::FInterpConstantTo(Rotation.Yaw, static_cast<double>(TargetYaw), DeltaSeconds, DegreesPerSecond);
	Hinge->SetRelativeRotation(Rotation);
	if (FMath::IsNearlyEqual(Rotation.Yaw, static_cast<double>(TargetYaw), 0.01))
	{
		SetMoving(false);
	}
}

bool ARealtyDoor::CanInteract_Implementation(const APawn* User) const
{
	return !IsActorTickEnabled() && (!IsOpen() || IsDoorwayClear());
}

FText ARealtyDoor::GetInteractionPrompt_Implementation() const
{
	return IsOpen() ? LOCTEXT("Close", "Close door") : LOCTEXT("Open", "Open door");
}

FVector ARealtyDoor::GetInteractionLocation_Implementation() const
{
	return Leaf->GetComponentLocation();
}

void ARealtyDoor::Interact_Implementation(APawn* User)
{
	if (!User || !CanInteract_Implementation(User))
	{
		return;
	}
	if (IsOpen())
	{
		TargetYaw = 0.f;
	}
	else
	{
		// Positive yaw carries the leaf from +X towards +Y, away from a user standing on the -Y side.
		const double UserSide = GetActorTransform().InverseTransformPosition(User->GetActorLocation()).Y;
		TargetYaw = UserSide < 0.0 ? OpenAngle : -OpenAngle;
	}
	SetMoving(true);
}

bool ARealtyDoor::IsDoorwayClear() const
{
	const FVector HalfExtent(LeafSize.X / 2.0, RealtyLife::DoorLeafThickness, LeafSize.Y / 2.0);
	const FVector Center = GetActorTransform().TransformPosition(FVector(HalfExtent.X, 0.0, HalfExtent.Z));
	return !GetWorld()->OverlapAnyTestByObjectType(
		Center, GetActorQuat(), FCollisionObjectQueryParams(ECC_Pawn), FCollisionShape::MakeBox(HalfExtent));
}

void ARealtyDoor::SetMoving(bool bMoving)
{
	// A moving leaf passes through pawns; otherwise it could trap one against a wall.
	Leaf->SetCollisionResponseToChannel(ECC_Pawn, bMoving ? ECR_Ignore : ECR_Block);
	SetActorTickEnabled(bMoving);
}

#undef LOCTEXT_NAMESPACE
