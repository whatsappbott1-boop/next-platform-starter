#include "Character/RealtyCharacter.h"

#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "InputAction.h"
#include "InputActionValue.h"
#include "InputMappingContext.h"
#include "InputModifiers.h"
#include "Interaction/RealtyInteractionComponent.h"
#include "Online/RealtyPlayerProfile.h"
#include "World/ApartmentLayout.h"
#include "World/RealtyGreybox.h"

namespace
{
	constexpr float EyeHeight = 70.f;

	FLinearColor GetSkinColor(const FString& SkinTone)
	{
		// Catalog ids run from tone_1, the lightest, to tone_6, the darkest.
		const int32 Tone = FMath::Clamp(FCString::Atoi(*SkinTone.RightChop(5)), 1, 6);
		return FMath::Lerp(FLinearColor(0.85f, 0.62f, 0.48f), FLinearColor(0.1f, 0.05f, 0.03f), (Tone - 1) / 5.f);
	}

	FLinearColor GetOutfitColor(int32 OutfitIndex)
	{
		// Evenly spread hues, so that any number of outfits can be told apart.
		return FLinearColor::MakeFromHSV8(static_cast<uint8>((140 + OutfitIndex * 97) % 256), 170, 150);
	}
}

ARealtyCharacter::ARealtyCharacter()
{
	PrimaryActorTick.bCanEverTick = false;
	BaseEyeHeight = EyeHeight;
	GetCapsuleComponent()->InitCapsuleSize(RealtyLife::FAgent::Radius, RealtyLife::FAgent::HalfHeight);

	UCharacterMovementComponent* Movement = GetCharacterMovement();
	Movement->MaxWalkSpeed = WalkSpeed;
	Movement->MaxStepHeight = RealtyLife::FAgent::StepHeight;
	Movement->RotationRate = FRotator(0.f, 540.f, 0.f);

	CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
	CameraBoom->SetupAttachment(RootComponent);
	CameraBoom->SetRelativeLocation(FVector(0.f, 0.f, EyeHeight));
	CameraBoom->bUsePawnControlRotation = true;

	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);

	Interaction = CreateDefaultSubobject<URealtyInteractionComponent>(TEXT("Interaction"));

	Body = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Body"));
	Body->SetupAttachment(RootComponent);
	Body->SetStaticMesh(RealtyGreybox::FindCylinder());
	Body->SetRelativeLocation(FVector(0.f, 0.f, -15.f));
	Body->SetRelativeScale3D(FVector(0.45f, 0.45f, 1.5f));
	Body->SetCollisionProfileName(TEXT("NoCollision"));

	Head = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Head"));
	Head->SetupAttachment(RootComponent);
	Head->SetStaticMesh(RealtyGreybox::FindSphere());
	Head->SetRelativeLocation(FVector(0.f, 0.f, 75.f));
	Head->SetRelativeScale3D(FVector(0.28f));
	Head->SetCollisionProfileName(TEXT("NoCollision"));
}

void ARealtyCharacter::BeginPlay()
{
	Super::BeginPlay();
	UpdateView();
}

void ARealtyCharacter::ApplyProfile(const FRealtyPlayerProfile& Profile, int32 OutfitIndex)
{
	LookScale = Profile.CameraSensitivity / 100.f;
	bInvertY = Profile.bCameraInvertY;
	RealtyGreybox::Paint(*Head, GetSkinColor(Profile.Appearance.SkinTone));
	RealtyGreybox::Paint(*Body, GetOutfitColor(OutfitIndex));
}

void ARealtyCharacter::ToggleFirstPerson()
{
	bFirstPerson = !bFirstPerson;
	UpdateView();
}

void ARealtyCharacter::ToggleRun()
{
	bRunning = !bRunning;
	GetCharacterMovement()->MaxWalkSpeed = bRunning ? RunSpeed : WalkSpeed;
}

void ARealtyCharacter::UpdateView()
{
	CameraBoom->TargetArmLength = bFirstPerson ? 0.f : ThirdPersonDistance;
	CameraBoom->bDoCollisionTest = !bFirstPerson;
	// First person faces where the camera looks; third person turns towards where it walks.
	bUseControllerRotationYaw = bFirstPerson;
	GetCharacterMovement()->bOrientRotationToMovement = !bFirstPerson;
	Body->SetOwnerNoSee(bFirstPerson);
	Head->SetOwnerNoSee(bFirstPerson);
}

void ARealtyCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);

	if (!InputMapping)
	{
		CreateInput();
	}
	if (const APlayerController* Player = GetController<APlayerController>())
	{
		if (auto* Subsystem = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(Player->GetLocalPlayer()))
		{
			Subsystem->AddMappingContext(InputMapping, 0);
		}
	}

	UEnhancedInputComponent* Input = CastChecked<UEnhancedInputComponent>(PlayerInputComponent);
	Input->BindAction(MoveAction, ETriggerEvent::Triggered, this, &ARealtyCharacter::Move);
	Input->BindAction(MouseLookAction, ETriggerEvent::Triggered, this, &ARealtyCharacter::LookWithMouse);
	Input->BindAction(StickLookAction, ETriggerEvent::Triggered, this, &ARealtyCharacter::LookWithStick);
	Input->BindAction(InteractAction, ETriggerEvent::Started, Interaction.Get(), &URealtyInteractionComponent::Interact);
	Input->BindAction(ToggleViewAction, ETriggerEvent::Started, this, &ARealtyCharacter::ToggleFirstPerson);
	Input->BindAction(ToggleRunAction, ETriggerEvent::Started, this, &ARealtyCharacter::ToggleRun);
}

/** Built in code because input assets can only be created in the editor. Replace with assets there. */
void ARealtyCharacter::CreateInput()
{
	InputMapping = NewObject<UInputMappingContext>(this);
	const auto NewAction = [this](EInputActionValueType Type)
	{
		UInputAction* Action = NewObject<UInputAction>(this);
		Action->ValueType = Type;
		return Action;
	};
	MoveAction = NewAction(EInputActionValueType::Axis2D);
	MouseLookAction = NewAction(EInputActionValueType::Axis2D);
	StickLookAction = NewAction(EInputActionValueType::Axis2D);
	InteractAction = NewAction(EInputActionValueType::Boolean);
	ToggleViewAction = NewAction(EInputActionValueType::Boolean);
	ToggleRunAction = NewAction(EInputActionValueType::Boolean);

	// Keys produce +X. Swizzling moves that to Y, which is forward; negating reverses it.
	const auto MapMoveKey = [this](const FKey& Key, bool bForwardAxis, bool bNegative)
	{
		FEnhancedActionKeyMapping& Mapping = InputMapping->MapKey(MoveAction, Key);
		if (bForwardAxis)
		{
			Mapping.Modifiers.Add(NewObject<UInputModifierSwizzleAxis>(InputMapping));
		}
		if (bNegative)
		{
			Mapping.Modifiers.Add(NewObject<UInputModifierNegate>(InputMapping));
		}
	};
	MapMoveKey(EKeys::W, true, false);
	MapMoveKey(EKeys::S, true, true);
	MapMoveKey(EKeys::D, false, false);
	MapMoveKey(EKeys::A, false, true);

	// The on-screen sticks arrive as these two keys.
	InputMapping->MapKey(MoveAction, EKeys::Gamepad_Left2D).Modifiers.Add(NewObject<UInputModifierDeadZone>(InputMapping));
	InputMapping->MapKey(StickLookAction, EKeys::Gamepad_Right2D).Modifiers.Add(NewObject<UInputModifierDeadZone>(InputMapping));
	InputMapping->MapKey(MouseLookAction, EKeys::Mouse2D);

	InputMapping->MapKey(InteractAction, EKeys::E);
	InputMapping->MapKey(InteractAction, EKeys::Gamepad_FaceButton_Bottom);
	InputMapping->MapKey(ToggleViewAction, EKeys::V);
	InputMapping->MapKey(ToggleViewAction, EKeys::Gamepad_FaceButton_Top);
	InputMapping->MapKey(ToggleRunAction, EKeys::LeftShift);
	InputMapping->MapKey(ToggleRunAction, EKeys::Gamepad_LeftThumbstick);
}

void ARealtyCharacter::Move(const FInputActionValue& Value)
{
	const FVector2D Direction = Value.Get<FVector2D>();
	const FRotationMatrix Heading(FRotator(0.0, GetControlRotation().Yaw, 0.0));
	AddMovementInput(Heading.GetUnitAxis(EAxis::X), Direction.Y);
	AddMovementInput(Heading.GetUnitAxis(EAxis::Y), Direction.X);
}

void ARealtyCharacter::LookWithMouse(const FInputActionValue& Value)
{
	AddLook(Value.Get<FVector2D>() * MouseDegrees);
}

void ARealtyCharacter::LookWithStick(const FInputActionValue& Value)
{
	AddLook(Value.Get<FVector2D>() * StickDegreesPerSecond * GetWorld()->GetDeltaSeconds());
}

void ARealtyCharacter::AddLook(const FVector2D& Degrees)
{
	AddControllerYawInput(Degrees.X * LookScale);
	AddControllerPitchInput(Degrees.Y * LookScale * (bInvertY ? -1.f : 1.f));
}
