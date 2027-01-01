#include "UI/RealtyHudWidget.h"

#include "Character/RealtyCharacter.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/HorizontalBox.h"
#include "Components/HorizontalBoxSlot.h"
#include "Engine/GameInstance.h"
#include "Interaction/RealtyInteractionComponent.h"
#include "Online/RealtyApiClient.h"
#include "UI/RealtyWidgetBuilder.h"

#define LOCTEXT_NAMESPACE "RealtyHudWidget"

void URealtyHudWidget::NativeOnInitialized()
{
	Super::NativeOnInitialized();

	// Touches that miss a button must reach the game and its on-screen sticks.
	SetVisibility(ESlateVisibility::SelfHitTestInvisible);
	UCanvasPanel* Canvas = WidgetTree->ConstructWidget<UCanvasPanel>();
	WidgetTree->RootWidget = Canvas;

	/** Corner is where on the screen the widget's own matching corner goes. */
	const auto Place = [Canvas](UWidget* Widget, const FVector2D& Corner, const FVector2D& Offset)
	{
		UCanvasPanelSlot* PanelSlot = Canvas->AddChildToCanvas(Widget);
		PanelSlot->SetAnchors(FAnchors(Corner.X, Corner.Y));
		PanelSlot->SetAlignment(Corner);
		PanelSlot->SetPosition(Offset);
		PanelSlot->SetAutoSize(true);
	};

	NameText = RealtyWidgetBuilder::MakeText(*WidgetTree, FText::GetEmpty(), 22);
	Place(NameText, FVector2D(0.0, 0.0), FVector2D(40.0, 30.0));
	StatusText = RealtyWidgetBuilder::MakeText(*WidgetTree, FText::GetEmpty(), 16, FLinearColor(1.f, 0.6f, 0.4f));
	Place(StatusText, FVector2D(0.0, 0.0), FVector2D(40.0, 70.0));

	UTextBlock* Label = nullptr;
	InteractButton = RealtyWidgetBuilder::MakeButton(*WidgetTree, FText::GetEmpty(), 26, &Label);
	InteractLabel = Label;
	InteractButton->SetVisibility(ESlateVisibility::Collapsed);
	// Above the right stick, within reach of the right thumb.
	Place(InteractButton, FVector2D(1.0, 0.5), FVector2D(-60.0, 0.0));

	UHorizontalBox* Bar = WidgetTree->ConstructWidget<UHorizontalBox>();
	Place(Bar, FVector2D(1.0, 0.0), FVector2D(-40.0, 30.0));
	const auto AddButton = [this, Bar](const FText& Text)
	{
		UButton* Button = RealtyWidgetBuilder::MakeButton(*WidgetTree, Text, 18);
		Bar->AddChildToHorizontalBox(Button)->SetPadding(FMargin(8.f, 0.f));
		return Button;
	};
	UButton* ViewButton = AddButton(LOCTEXT("View", "View"));
	UButton* RunButton = AddButton(LOCTEXT("Run", "Run"));
	OutfitButton = AddButton(LOCTEXT("Outfit", "Outfit"));
	UButton* SignOutButton = AddButton(LOCTEXT("SignOut", "Sign out"));

	InteractButton->OnClicked.AddDynamic(this, &URealtyHudWidget::HandleInteractClicked);
	ViewButton->OnClicked.AddDynamic(this, &URealtyHudWidget::HandleViewClicked);
	RunButton->OnClicked.AddDynamic(this, &URealtyHudWidget::HandleRunClicked);
	OutfitButton->OnClicked.AddDynamic(this, &URealtyHudWidget::HandleOutfitClicked);
	SignOutButton->OnClicked.AddDynamic(this, &URealtyHudWidget::HandleSignOutClicked);
}

void URealtyHudWidget::NativeTick(const FGeometry& MyGeometry, float InDeltaTime)
{
	Super::NativeTick(MyGeometry, InDeltaTime);

	const ARealtyCharacter* PlayerCharacter = GetPlayerCharacter();
	const FText Prompt = PlayerCharacter ? PlayerCharacter->GetInteraction()->GetPrompt() : FText::GetEmpty();
	InteractButton->SetVisibility(Prompt.IsEmpty() ? ESlateVisibility::Collapsed : ESlateVisibility::Visible);
	InteractLabel->SetText(Prompt);

	const TOptional<FRealtyPlayerProfile>& Profile = GetApiClient().GetProfile();
	NameText->SetText(Profile.IsSet() ? FText::FromString(Profile->DisplayName) : FText::GetEmpty());
}

void URealtyHudWidget::HandleInteractClicked()
{
	if (const ARealtyCharacter* PlayerCharacter = GetPlayerCharacter())
	{
		PlayerCharacter->GetInteraction()->Interact();
	}
}

void URealtyHudWidget::HandleViewClicked()
{
	if (ARealtyCharacter* PlayerCharacter = GetPlayerCharacter())
	{
		PlayerCharacter->ToggleFirstPerson();
	}
}

void URealtyHudWidget::HandleRunClicked()
{
	if (ARealtyCharacter* PlayerCharacter = GetPlayerCharacter())
	{
		PlayerCharacter->ToggleRun();
	}
}

void URealtyHudWidget::HandleOutfitClicked()
{
	URealtyApiClient& Api = GetApiClient();
	const TArray<FString>& Outfits = Api.GetOutfits();
	if (!Api.IsSignedIn() || Outfits.IsEmpty())
	{
		return;
	}
	const int32 Current = Outfits.IndexOfByKey(Api.GetProfile()->Appearance.Outfit);
	// The character changes only once the backend has confirmed the save.
	OutfitButton->SetIsEnabled(false);
	Api.SaveOutfit(Outfits[(Current + 1) % Outfits.Num()], FRealtyApiCompleted::CreateUObject(this, &URealtyHudWidget::HandleOutfitSaved));
}

void URealtyHudWidget::HandleOutfitSaved(const FRealtyApiError* Error)
{
	OutfitButton->SetIsEnabled(true);
	StatusText->SetText(Error ? Error->Message : FText::GetEmpty());
}

void URealtyHudWidget::HandleSignOutClicked()
{
	// Replies to requests still in flight are dropped on sign-out, including a pending save.
	OutfitButton->SetIsEnabled(true);
	GetApiClient().Logout();
}

ARealtyCharacter* URealtyHudWidget::GetPlayerCharacter() const
{
	return GetOwningPlayerPawn<ARealtyCharacter>();
}

URealtyApiClient& URealtyHudWidget::GetApiClient() const
{
	return *GetGameInstance()->GetSubsystem<URealtyApiClient>();
}

#undef LOCTEXT_NAMESPACE
