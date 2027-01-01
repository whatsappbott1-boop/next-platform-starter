#include "World/RealtyTestApartment.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "World/RealtyDoor.h"
#include "World/RealtyGreybox.h"
#include "World/RealtyRoomLight.h"

namespace
{
	constexpr float SlabThickness = 20.f;

	const RealtyLife::FApartmentLayout& GetLayout()
	{
		static const RealtyLife::FApartmentLayout Layout = RealtyLife::MakeTestApartment();
		return Layout;
	}

	FVector ToVector(const RealtyLife::FPoint& Point)
	{
		return FVector(Point.X, Point.Y, Point.Z);
	}

	FLinearColor GetColor(RealtyLife::EFinish Finish)
	{
		switch (Finish)
		{
		case RealtyLife::EFinish::Fabric:
			return FLinearColor(0.15f, 0.25f, 0.4f);
		case RealtyLife::EFinish::Wood:
			return FLinearColor(0.4f, 0.25f, 0.12f);
		case RealtyLife::EFinish::Metal:
			return FLinearColor(0.35f, 0.37f, 0.4f);
		case RealtyLife::EFinish::White:
			break;
		}
		return FLinearColor(0.85f, 0.85f, 0.85f);
	}
}

ARealtyTestApartment::ARealtyTestApartment()
{
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Cube = RealtyGreybox::FindCube();

	Sun = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sun"));
	Sun->SetupAttachment(RootComponent);
	Sun->SetMobility(EComponentMobility::Movable);
	Sun->SetRelativeRotation(FRotator(-40.f, 35.f, 0.f));
	Sun->SetIntensity(4.f);
}

FVector ARealtyTestApartment::GetPlayerStart() const
{
	return GetActorTransform().TransformPosition(ToVector(GetLayout().PlayerStart));
}

void ARealtyTestApartment::BeginPlay()
{
	Super::BeginPlay();
	BuildShell();
	BuildFurniture();
	SpawnDoors();
	SpawnLights();
}

void ARealtyTestApartment::BuildShell()
{
	const RealtyLife::FApartmentLayout& Layout = GetLayout();
	std::vector<RealtyLife::FBlock> Floors;
	std::vector<RealtyLife::FBlock> Ceilings;
	for (const RealtyLife::FRoom& Room : Layout.Rooms)
	{
		Floors.push_back({{Room.MinX, Room.MinY, -SlabThickness}, {Room.MaxX, Room.MaxY, 0.f}});
		if (Room.bHasCeiling)
		{
			const float Bottom = Layout.CeilingHeight;
			Ceilings.push_back({{Room.MinX, Room.MinY, Bottom}, {Room.MaxX, Room.MaxY, Bottom + SlabThickness}});
		}
	}
	AddBlocks(RealtyLife::BuildWallBlocks(Layout), FLinearColor(0.8f, 0.78f, 0.72f));
	AddBlocks(Floors, FLinearColor(0.3f, 0.22f, 0.15f));
	AddBlocks(Ceilings, FLinearColor(0.9f, 0.9f, 0.9f));
}

void ARealtyTestApartment::BuildFurniture()
{
	using RealtyLife::EFinish;
	for (const EFinish Finish : {EFinish::Fabric, EFinish::Wood, EFinish::White, EFinish::Metal})
	{
		std::vector<RealtyLife::FBlock> Blocks;
		for (const RealtyLife::FFurniture& Item : GetLayout().Furniture)
		{
			if (Item.Finish == Finish)
			{
				Blocks.push_back(Item.Block);
			}
		}
		AddBlocks(Blocks, GetColor(Finish));
	}
}

void ARealtyTestApartment::AddBlocks(const std::vector<RealtyLife::FBlock>& Blocks, const FLinearColor& Color)
{
	UMaterialInstanceDynamic* Material = UMaterialInstanceDynamic::Create(Cube->GetMaterial(0), this);
	Material->SetVectorParameterValue(RealtyGreybox::ColorParameter, Color);

	for (const RealtyLife::FBlock& Block : Blocks)
	{
		const FVector Min = ToVector(Block.Min);
		const FVector Max = ToVector(Block.Max);
		UStaticMeshComponent* Component = NewObject<UStaticMeshComponent>(this);
		Component->SetStaticMesh(Cube);
		Component->SetMaterial(0, Material);
		Component->SetCollisionProfileName(TEXT("BlockAll"));
		Component->SetupAttachment(RootComponent);
		Component->SetRelativeTransform(FTransform(FQuat::Identity, (Min + Max) / 2.0, (Max - Min) / 100.0));
		Component->RegisterComponent();
		AddInstanceComponent(Component);
	}
}

void ARealtyTestApartment::SpawnDoors()
{
	for (const RealtyLife::FDoorPlacement& Placement : RealtyLife::BuildDoors(GetLayout()))
	{
		const FTransform Local(FRotator(0.f, Placement.bRunsAlongX ? 0.f : 90.f, 0.f), ToVector(Placement.Hinge));
		if (ARealtyDoor* Door = GetWorld()->SpawnActor<ARealtyDoor>(ARealtyDoor::StaticClass(), Local * GetActorTransform()))
		{
			Door->SetLeafSize(Placement.Width, Placement.Height);
			Door->AttachToActor(this, FAttachmentTransformRules::KeepWorldTransform);
		}
	}
}

void ARealtyTestApartment::SpawnLights()
{
	const RealtyLife::FApartmentLayout& Layout = GetLayout();
	for (const RealtyLife::FRoom& Room : Layout.Rooms)
	{
		const FTransform Local(ToVector(Room.LightSwitch));
		if (ARealtyRoomLight* Light = GetWorld()->SpawnActor<ARealtyRoomLight>(ARealtyRoomLight::StaticClass(), Local * GetActorTransform()))
		{
			const FVector Lamp((Room.MinX + Room.MaxX) / 2.f, (Room.MinY + Room.MaxY) / 2.f, Layout.CeilingHeight - 40.f);
			Light->SetLampLocation(GetActorTransform().TransformPosition(Lamp));
			Light->AttachToActor(this, FAttachmentTransformRules::KeepWorldTransform);
		}
	}
}
