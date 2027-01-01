#include "UI/RealtyLoginWidget.h"

#include "Components/Border.h"
#include "Components/EditableTextBox.h"
#include "Components/SizeBox.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"
#include "Engine/GameInstance.h"
#include "Online/RealtyApiClient.h"
#include "UI/RealtyWidgetBuilder.h"

#define LOCTEXT_NAMESPACE "RealtyLoginWidget"

void URealtyLoginWidget::NativeOnInitialized()
{
	Super::NativeOnInitialized();

	UBorder* Background = WidgetTree->ConstructWidget<UBorder>();
	Background->SetBrushColor(FLinearColor(0.02f, 0.03f, 0.05f, 1.f));
	Background->SetHorizontalAlignment(HAlign_Center);
	Background->SetVerticalAlignment(VAlign_Center);
	WidgetTree->RootWidget = Background;

	USizeBox* Column = WidgetTree->ConstructWidget<USizeBox>();
	Column->SetWidthOverride(560.f);
	Background->SetContent(Column);
	UVerticalBox* Rows = WidgetTree->ConstructWidget<UVerticalBox>();
	Column->SetContent(Rows);

	const auto AddRow = [Rows](UWidget* Widget)
	{
		Rows->AddChildToVerticalBox(Widget)->SetPadding(FMargin(0.f, 8.f));
	};
	const auto MakeTextBox = [this](const FText& Hint, EVirtualKeyboardType::Type Keyboard)
	{
		UEditableTextBox* Box = WidgetTree->ConstructWidget<UEditableTextBox>();
		Box->SetHintText(Hint);
		Box->KeyboardType = Keyboard;
		return Box;
	};

	EmailBox = MakeTextBox(LOCTEXT("Email", "Email"), EVirtualKeyboardType::Email);
	PasswordBox = MakeTextBox(LOCTEXT("Password", "Password"), EVirtualKeyboardType::Password);
	PasswordBox->SetIsPassword(true);
	DisplayNameBox = MakeTextBox(LOCTEXT("DisplayName", "Display name (new accounts only)"), EVirtualKeyboardType::Default);
	LoginButton = RealtyWidgetBuilder::MakeButton(*WidgetTree, LOCTEXT("LogIn", "Sign in"), 22);
	RegisterButton = RealtyWidgetBuilder::MakeButton(*WidgetTree, LOCTEXT("Register", "Create account"), 22);
	StatusText = RealtyWidgetBuilder::MakeText(*WidgetTree, FText::GetEmpty(), 16, FLinearColor(1.f, 0.6f, 0.4f));
	StatusText->SetAutoWrapText(true);

	AddRow(RealtyWidgetBuilder::MakeText(*WidgetTree, LOCTEXT("Title", "Realty Life"), 40));
	AddRow(EmailBox);
	AddRow(PasswordBox);
	AddRow(LoginButton);
	AddRow(DisplayNameBox);
	AddRow(RegisterButton);
	AddRow(StatusText);

	LoginButton->OnClicked.AddDynamic(this, &URealtyLoginWidget::HandleLoginClicked);
	RegisterButton->OnClicked.AddDynamic(this, &URealtyLoginWidget::HandleRegisterClicked);
}

void URealtyLoginWidget::Reset()
{
	PasswordBox->SetText(FText::GetEmpty());
	StatusText->SetText(FText::GetEmpty());
	SetBusy(false);
}

void URealtyLoginWidget::HandleLoginClicked()
{
	SetBusy(true);
	GetApiClient().Login(EmailBox->GetText().ToString(), PasswordBox->GetText().ToString(),
		FRealtyApiCompleted::CreateUObject(this, &URealtyLoginWidget::HandleCompleted));
}

void URealtyLoginWidget::HandleRegisterClicked()
{
	SetBusy(true);
	GetApiClient().Register(EmailBox->GetText().ToString(), PasswordBox->GetText().ToString(),
		DisplayNameBox->GetText().ToString(), FRealtyApiCompleted::CreateUObject(this, &URealtyLoginWidget::HandleCompleted));
}

void URealtyLoginWidget::HandleCompleted(const FRealtyApiError* Error)
{
	// On success the player controller replaces this screen.
	SetBusy(false);
	StatusText->SetText(Error ? Error->Message : FText::GetEmpty());
}

void URealtyLoginWidget::SetBusy(bool bBusy)
{
	LoginButton->SetIsEnabled(!bBusy);
	RegisterButton->SetIsEnabled(!bBusy);
	if (bBusy)
	{
		StatusText->SetText(LOCTEXT("Connecting", "Connecting..."));
	}
}

URealtyApiClient& URealtyLoginWidget::GetApiClient() const
{
	return *GetGameInstance()->GetSubsystem<URealtyApiClient>();
}

#undef LOCTEXT_NAMESPACE
