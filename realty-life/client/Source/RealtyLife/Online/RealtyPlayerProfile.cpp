#include "Online/RealtyPlayerProfile.h"

#include "Dom/JsonObject.h"

TOptional<FRealtyPlayerProfile> FRealtyPlayerProfile::FromJson(const TSharedPtr<FJsonObject>& Json)
{
	const TSharedPtr<FJsonObject>* Settings = nullptr;
	const TSharedPtr<FJsonObject>* Character = nullptr;
	FRealtyPlayerProfile Profile;
	const bool bComplete = Json.IsValid() &&
		Json->TryGetNumberField(TEXT("version"), Profile.Version) &&
		Json->TryGetStringField(TEXT("displayName"), Profile.DisplayName) &&
		Json->TryGetObjectField(TEXT("settings"), Settings) &&
		(*Settings)->TryGetNumberField(TEXT("cameraSensitivity"), Profile.CameraSensitivity) &&
		(*Settings)->TryGetBoolField(TEXT("cameraInvertY"), Profile.bCameraInvertY) &&
		Json->TryGetObjectField(TEXT("character"), Character) &&
		(*Character)->TryGetStringField(TEXT("bodyType"), Profile.Appearance.BodyType) &&
		(*Character)->TryGetStringField(TEXT("skinTone"), Profile.Appearance.SkinTone) &&
		(*Character)->TryGetStringField(TEXT("hairStyle"), Profile.Appearance.HairStyle) &&
		(*Character)->TryGetStringField(TEXT("outfit"), Profile.Appearance.Outfit);
	return bComplete ? TOptional<FRealtyPlayerProfile>(Profile) : TOptional<FRealtyPlayerProfile>();
}
