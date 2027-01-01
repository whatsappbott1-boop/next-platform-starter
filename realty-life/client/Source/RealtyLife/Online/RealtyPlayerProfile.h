#pragma once

#include "CoreMinimal.h"

class FJsonObject;

/** Option ids from the backend's character catalog. */
struct FRealtyCharacterAppearance
{
	FString BodyType;
	FString SkinTone;
	FString HairStyle;
	FString Outfit;
};

/** The player's profile as last confirmed by the backend. Mirrors `GET /v1/profile`. */
struct FRealtyPlayerProfile
{
	int32 Version = 0;
	FString DisplayName;
	int32 CameraSensitivity = 100;
	bool bCameraInvertY = false;
	FRealtyCharacterAppearance Appearance;

	/** Empty when the JSON is not a complete profile. */
	static TOptional<FRealtyPlayerProfile> FromJson(const TSharedPtr<FJsonObject>& Json);
};
