#include "World/RealtyGreybox.h"

#include "Components/PrimitiveComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "UObject/ConstructorHelpers.h"

UStaticMesh* RealtyGreybox::FindCube()
{
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Mesh(TEXT("/Engine/BasicShapes/Cube.Cube"));
	return Mesh.Object;
}

UStaticMesh* RealtyGreybox::FindCylinder()
{
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Mesh(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	return Mesh.Object;
}

UStaticMesh* RealtyGreybox::FindSphere()
{
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Mesh(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	return Mesh.Object;
}

void RealtyGreybox::Paint(UPrimitiveComponent& Component, const FLinearColor& Color)
{
	if (UMaterialInstanceDynamic* Material = Component.CreateAndSetMaterialInstanceDynamic(0))
	{
		Material->SetVectorParameterValue(ColorParameter, Color);
	}
}
