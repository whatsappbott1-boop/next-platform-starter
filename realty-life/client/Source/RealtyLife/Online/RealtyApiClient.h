#pragma once

#include "CoreMinimal.h"
#include "Online/RealtyPlayerProfile.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "RealtyApiClient.generated.h"

class FJsonObject;

/** Why a request failed. Code is the backend's stable error code, or one of the client's own below. */
struct FRealtyApiError
{
	FString Code;
	FText Message;
};

/** Receives null on success. Bind with BindUObject or BindWeakLambda so that a late reply is harmless. */
DECLARE_DELEGATE_OneParam(FRealtyApiCompleted, const FRealtyApiError* /*Error*/);
DECLARE_MULTICAST_DELEGATE(FRealtyProfileChanged);
DECLARE_MULTICAST_DELEGATE(FRealtySignedOut);

/**
 * The game's only connection to the backend. Holds the session and the last confirmed profile.
 *
 * Tokens are kept in memory only, so players sign in on every launch. Persisting them needs the iOS
 * Keychain and Android Keystore; writing them to a save game would expose them.
 */
UCLASS()
class URealtyApiClient : public UGameInstanceSubsystem
{
	GENERATED_BODY()

public:
	FRealtyProfileChanged OnProfileChanged;
	/** Fires when the player signs out and when the backend ends the session. */
	FRealtySignedOut OnSignedOut;

	/** Both complete once the profile has been loaded as well. */
	void Register(const FString& Email, const FString& Password, const FString& DisplayName, FRealtyApiCompleted Completed);
	void Login(const FString& Email, const FString& Password, FRealtyApiCompleted Completed);
	void Logout();

	/**
	 * Saves a new outfit. If another device changed the profile first, the save fails and that newer
	 * profile becomes the current one.
	 */
	void SaveOutfit(const FString& Outfit, FRealtyApiCompleted Completed);

	bool IsSignedIn() const { return Profile.IsSet(); }
	const TOptional<FRealtyPlayerProfile>& GetProfile() const { return Profile; }
	/** Selectable outfit ids. Empty until signed in. */
	const TArray<FString>& GetOutfits() const { return Outfits; }

private:
	using FJson = TSharedPtr<FJsonObject>;
	/** Error is null on success. Body is the parsed response, which may be null either way. */
	using FResponseHandler = TFunction<void(const FRealtyApiError* Error, const FJson& Body)>;

	void Authenticate(const TCHAR* Path, const TSharedRef<FJsonObject>& Body, FRealtyApiCompleted Completed);
	void LoadOutfits(FRealtyApiCompleted Completed);
	void LoadProfile(FRealtyApiCompleted Completed);

	/** Sends with the access token, refreshing it once if the backend says it is no longer valid. */
	void SendAuthenticated(const TCHAR* Verb, const TCHAR* Path, FJson Body, FResponseHandler Handler);
	void Send(const TCHAR* Verb, const TCHAR* Path, const FJson& Body, const FString& Bearer, FResponseHandler Handler);

	using FRefreshHandler = TFunction<void(const FRealtyApiError* Error)>;

	/**
	 * Gets a new access token. Concurrent callers share one request: the backend treats use of an older
	 * refresh token as theft and ends the session.
	 */
	void RefreshSession(FRefreshHandler Handler);

	bool AcceptTokens(const FJson& Body);
	bool AcceptProfile(const FJson& Body);
	void ClearSession();

	FString AccessToken;
	FString RefreshToken;
	TOptional<FRealtyPlayerProfile> Profile;
	TArray<FString> Outfits;
	TArray<FRefreshHandler> PendingRefreshes;
	/** Replies to requests from an earlier session are dropped, so they cannot revive it. */
	int32 SessionGeneration = 0;
};
