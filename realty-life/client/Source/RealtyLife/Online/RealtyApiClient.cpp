#include "Online/RealtyApiClient.h"

#include "Dom/JsonObject.h"
#include "HttpModule.h"
#include "Interfaces/IHttpResponse.h"
#include "Online/RealtyOnlineSettings.h"
#include "RealtyLife.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

#define LOCTEXT_NAMESPACE "RealtyApiClient"

namespace
{
	FRealtyApiError UnexpectedResponse()
	{
		return {TEXT("UNEXPECTED_RESPONSE"), LOCTEXT("UnexpectedResponse", "The server sent an unexpected reply.")};
	}

	bool IsAllowedUrl(const FString& Url)
	{
#if UE_BUILD_SHIPPING
		return Url.StartsWith(TEXT("https://"));
#else
		return Url.StartsWith(TEXT("https://")) || Url.StartsWith(TEXT("http://"));
#endif
	}

	FRealtyApiError ReadError(const TSharedPtr<FJsonObject>& Body)
	{
		const TSharedPtr<FJsonObject>* Error = nullptr;
		FString Code;
		FString Message;
		if (Body.IsValid() && Body->TryGetObjectField(TEXT("error"), Error) &&
			(*Error)->TryGetStringField(TEXT("code"), Code) && (*Error)->TryGetStringField(TEXT("message"), Message))
		{
			// For invalid input, the first field's message says more than the general one.
			const TArray<TSharedPtr<FJsonValue>>* Details = nullptr;
			const TSharedPtr<FJsonObject>* First = nullptr;
			if ((*Error)->TryGetArrayField(TEXT("details"), Details) && Details->Num() > 0 && (*Details)[0]->TryGetObject(First))
			{
				(*First)->TryGetStringField(TEXT("message"), Message);
			}
			return {Code, FText::FromString(Message)};
		}
		return UnexpectedResponse();
	}
}

void URealtyApiClient::Register(const FString& Email, const FString& Password, const FString& DisplayName, FRealtyApiCompleted Completed)
{
	const TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetStringField(TEXT("email"), Email);
	Body->SetStringField(TEXT("password"), Password);
	Body->SetStringField(TEXT("displayName"), DisplayName);
	Authenticate(TEXT("/v1/auth/register"), Body, MoveTemp(Completed));
}

void URealtyApiClient::Login(const FString& Email, const FString& Password, FRealtyApiCompleted Completed)
{
	const TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetStringField(TEXT("email"), Email);
	Body->SetStringField(TEXT("password"), Password);
	Authenticate(TEXT("/v1/auth/login"), Body, MoveTemp(Completed));
}

void URealtyApiClient::Authenticate(const TCHAR* Path, const TSharedRef<FJsonObject>& Body, FRealtyApiCompleted Completed)
{
	Send(TEXT("POST"), Path, Body, FString(),
		[this, Completed](const FRealtyApiError* Error, const FJson& Response)
		{
			if (!Error && AcceptTokens(Response))
			{
				LoadOutfits(Completed);
				return;
			}
			const FRealtyApiError Failure = Error ? *Error : UnexpectedResponse();
			Completed.ExecuteIfBound(&Failure);
		});
}

void URealtyApiClient::LoadOutfits(FRealtyApiCompleted Completed)
{
	Send(TEXT("GET"), TEXT("/v1/character-catalog"), nullptr, FString(),
		[this, Completed](const FRealtyApiError* Error, const FJson& Response)
		{
			const TSharedPtr<FJsonObject>* Outfit = nullptr;
			if (!Error && Response.IsValid() && Response->TryGetObjectField(TEXT("outfit"), Outfit) &&
				(*Outfit)->TryGetStringArrayField(TEXT("options"), Outfits))
			{
				LoadProfile(Completed);
				return;
			}
			const FRealtyApiError Failure = Error ? *Error : UnexpectedResponse();
			Completed.ExecuteIfBound(&Failure);
		});
}

void URealtyApiClient::LoadProfile(FRealtyApiCompleted Completed)
{
	SendAuthenticated(TEXT("GET"), TEXT("/v1/profile"), nullptr,
		[this, Completed](const FRealtyApiError* Error, const FJson& Response)
		{
			if (!Error && AcceptProfile(Response))
			{
				Completed.ExecuteIfBound(nullptr);
				return;
			}
			const FRealtyApiError Failure = Error ? *Error : UnexpectedResponse();
			Completed.ExecuteIfBound(&Failure);
		});
}

void URealtyApiClient::SaveOutfit(const FString& Outfit, FRealtyApiCompleted Completed)
{
	if (!Profile.IsSet())
	{
		const FRealtyApiError Failure{TEXT("NOT_SIGNED_IN"), LOCTEXT("NotSignedIn", "Sign in to save changes.")};
		Completed.ExecuteIfBound(&Failure);
		return;
	}

	const TSharedRef<FJsonObject> Character = MakeShared<FJsonObject>();
	Character->SetStringField(TEXT("outfit"), Outfit);
	const TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetNumberField(TEXT("version"), Profile->Version);
	Body->SetObjectField(TEXT("character"), Character);

	SendAuthenticated(TEXT("PATCH"), TEXT("/v1/profile"), Body,
		[this, Completed](const FRealtyApiError* Error, const FJson& Response)
		{
			if (!Error && AcceptProfile(Response))
			{
				Completed.ExecuteIfBound(nullptr);
				return;
			}
			const FRealtyApiError Failure = Error ? *Error : UnexpectedResponse();
			if (Failure.Code == TEXT("PROFILE_VERSION_CONFLICT"))
			{
				const TSharedPtr<FJsonObject>* Details = nullptr;
				if (Response->GetObjectField(TEXT("error"))->TryGetObjectField(TEXT("details"), Details))
				{
					AcceptProfile(*Details);
				}
			}
			Completed.ExecuteIfBound(&Failure);
		});
}

void URealtyApiClient::Logout()
{
	if (!AccessToken.IsEmpty())
	{
		// The player is signed out locally whatever the backend answers.
		Send(TEXT("POST"), TEXT("/v1/auth/logout"), nullptr, AccessToken, [](const FRealtyApiError*, const FJson&) {});
	}
	ClearSession();
}

void URealtyApiClient::SendAuthenticated(const TCHAR* Verb, const TCHAR* Path, FJson Body, FResponseHandler Handler)
{
	Send(Verb, Path, Body, AccessToken,
		[this, Verb, Path, Body, Handler](const FRealtyApiError* Error, const FJson& Response)
		{
			if (!Error || Error->Code != TEXT("UNAUTHENTICATED"))
			{
				Handler(Error, Response);
				return;
			}
			RefreshSession(
				[this, Verb, Path, Body, Handler](const FRealtyApiError* RefreshError)
				{
					if (RefreshError)
					{
						Handler(RefreshError, nullptr);
						return;
					}
					Send(Verb, Path, Body, AccessToken, Handler);
				});
		});
}

void URealtyApiClient::RefreshSession(FRefreshHandler Handler)
{
	PendingRefreshes.Add(MoveTemp(Handler));
	if (PendingRefreshes.Num() > 1)
	{
		return;
	}

	const TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetStringField(TEXT("refreshToken"), RefreshToken);
	Send(TEXT("POST"), TEXT("/v1/auth/refresh"), Body, FString(),
		[this](const FRealtyApiError* Error, const FJson& Response)
		{
			const TArray<FRefreshHandler> Waiting = MoveTemp(PendingRefreshes);
			PendingRefreshes.Reset();

			TOptional<FRealtyApiError> Failure;
			if (Error)
			{
				Failure = *Error;
			}
			else if (!AcceptTokens(Response))
			{
				Failure = UnexpectedResponse();
			}
			if (Failure.IsSet() && Failure->Code == TEXT("INVALID_REFRESH_TOKEN"))
			{
				ClearSession();
			}
			for (const FRefreshHandler& Callback : Waiting)
			{
				Callback(Failure.GetPtrOrNull());
			}
		});
}

void URealtyApiClient::Send(const TCHAR* Verb, const TCHAR* Path, const FJson& Body, const FString& Bearer, FResponseHandler Handler)
{
	const URealtyOnlineSettings* Settings = GetDefault<URealtyOnlineSettings>();
	if (!IsAllowedUrl(Settings->ApiBaseUrl))
	{
		UE_LOG(LogRealtyLife, Error, TEXT("ApiBaseUrl is missing or not allowed in this build: '%s'"), *Settings->ApiBaseUrl);
		const FRealtyApiError Failure{TEXT("NOT_CONFIGURED"), LOCTEXT("NotConfigured", "Online services are not available.")};
		Handler(&Failure, nullptr);
		return;
	}

	const TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
	Request->SetVerb(Verb);
	Request->SetURL(Settings->ApiBaseUrl + Path);
	Request->SetTimeout(Settings->RequestTimeoutSeconds);
	Request->SetHeader(TEXT("Accept"), TEXT("application/json"));
	if (!Bearer.IsEmpty())
	{
		Request->SetHeader(TEXT("Authorization"), TEXT("Bearer ") + Bearer);
	}
	if (Body.IsValid())
	{
		FString Content;
		FJsonSerializer::Serialize(Body.ToSharedRef(), TJsonWriterFactory<>::Create(&Content));
		Request->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
		Request->SetContentAsString(Content);
	}

	// Completion runs on the game thread. Bodies are never logged: they contain passwords and tokens.
	Request->OnProcessRequestComplete().BindWeakLambda(this,
		[this, Path, Generation = SessionGeneration, Handler = MoveTemp(Handler)](
			FHttpRequestPtr, FHttpResponsePtr Response, bool bConnected)
		{
			if (Generation != SessionGeneration)
			{
				return;
			}
			if (!bConnected || !Response.IsValid())
			{
				UE_LOG(LogRealtyLife, Warning, TEXT("No response from %s"), Path);
				const FRealtyApiError Failure{TEXT("NETWORK"), LOCTEXT("Network", "Could not reach the server. Check your connection.")};
				Handler(&Failure, nullptr);
				return;
			}

			FJson Json;
			FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Response->GetContentAsString()), Json);
			if (EHttpResponseCodes::IsOk(Response->GetResponseCode()))
			{
				Handler(nullptr, Json);
				return;
			}
			const FRealtyApiError Failure = ReadError(Json);
			UE_LOG(LogRealtyLife, Warning, TEXT("%s failed: %d %s"), Path, Response->GetResponseCode(), *Failure.Code);
			Handler(&Failure, Json);
		});
	Request->ProcessRequest();
}

bool URealtyApiClient::AcceptTokens(const FJson& Body)
{
	return Body.IsValid() && Body->TryGetStringField(TEXT("accessToken"), AccessToken) &&
		Body->TryGetStringField(TEXT("refreshToken"), RefreshToken);
}

bool URealtyApiClient::AcceptProfile(const FJson& Body)
{
	TOptional<FRealtyPlayerProfile> Received = FRealtyPlayerProfile::FromJson(Body);
	if (!Received.IsSet())
	{
		return false;
	}
	Profile = MoveTemp(Received);
	OnProfileChanged.Broadcast();
	return true;
}

void URealtyApiClient::ClearSession()
{
	AccessToken.Reset();
	RefreshToken.Reset();
	Profile.Reset();
	Outfits.Reset();
	PendingRefreshes.Reset();
	++SessionGeneration;
	OnSignedOut.Broadcast();
}

#undef LOCTEXT_NAMESPACE
