#pragma once

#include "Blueprint/WidgetTree.h"
#include "Components/Button.h"
#include "Components/TextBlock.h"
#include "CoreMinimal.h"

/** Small helpers for widgets laid out in code. */
namespace RealtyWidgetBuilder
{
	inline UTextBlock* MakeText(UWidgetTree& Tree, const FText& Text, int32 Size, const FLinearColor& Color = FLinearColor::White)
	{
		UTextBlock* Block = Tree.ConstructWidget<UTextBlock>();
		Block->SetText(Text);
		Block->SetColorAndOpacity(FSlateColor(Color));
		FSlateFontInfo Font = Block->GetFont();
		Font.Size = Size;
		Block->SetFont(Font);
		return Block;
	}

	/** Returns the button; Label receives its text when given. */
	inline UButton* MakeButton(UWidgetTree& Tree, const FText& Text, int32 Size, UTextBlock** Label = nullptr)
	{
		UButton* Button = Tree.ConstructWidget<UButton>();
		UTextBlock* Block = MakeText(Tree, Text, Size, FLinearColor::Black);
		Button->AddChild(Block);
		if (Label)
		{
			*Label = Block;
		}
		return Button;
	}
}
