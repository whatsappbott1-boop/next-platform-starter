#pragma once

#include "CoreMinimal.h"

class UPrimitiveComponent;
class UStaticMesh;

/** Engine-supplied stand-ins used until real assets exist. Call the finders from constructors only. */
namespace RealtyGreybox
{
	/** The one parameter of BasicShapeMaterial, which all the basic shapes use. */
	inline const TCHAR* const ColorParameter = TEXT("Color");

	/** 100 cm cube centred on its origin. */
	UStaticMesh* FindCube();
	UStaticMesh* FindCylinder();
	UStaticMesh* FindSphere();

	void Paint(UPrimitiveComponent& Component, const FLinearColor& Color);
}
