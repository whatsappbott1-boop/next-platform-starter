#pragma once

#include <vector>

/**
 * Plan of an apartment and the geometry derived from it.
 *
 * Deliberately free of engine types so that Tests/Native can check, without Unreal, that every room
 * can be walked into. Units are centimetres, Z is up, and the floor surface is at Z = 0.
 */
namespace RealtyLife
{
	/** The space a player needs. RealtyCharacter sizes its capsule from these same numbers. */
	struct FAgent
	{
		static constexpr float Radius = 34.f;
		static constexpr float HalfHeight = 90.f;
		static constexpr float StepHeight = 45.f;
		static constexpr float ReachDistance = 220.f;
	};

	struct FPoint
	{
		float X = 0.f;
		float Y = 0.f;
		float Z = 0.f;
	};

	struct FBlock
	{
		FPoint Min;
		FPoint Max;
	};

	struct FRoom
	{
		const char* Name;
		/** Wall centre lines bounding the room. */
		float MinX, MinY, MaxX, MaxY;
		FPoint LightSwitch;
		bool bHasCeiling;
	};

	/** Axis-aligned wall, given by the centre line from (X1, Y1) to (X2, Y2) with X1 <= X2 and Y1 <= Y2. */
	struct FWall
	{
		float X1, Y1, X2, Y2;
		float Height;

		bool RunsAlongX() const { return Y1 == Y2; }
		float Length() const { return RunsAlongX() ? X2 - X1 : Y2 - Y1; }
	};

	/** A hole in a wall. Openings in one wall are listed in order of increasing Start. */
	struct FOpening
	{
		int WallIndex;
		/** Distance from the start of the wall. */
		float Start;
		float Width;
		float Bottom;
		float Top;
		bool bIsDoor;
	};

	enum class EFinish
	{
		Fabric,
		Wood,
		White,
		Metal,
	};

	struct FFurniture
	{
		const char* Name;
		FBlock Block;
		EFinish Finish;
	};

	struct FApartmentLayout
	{
		std::vector<FRoom> Rooms;
		std::vector<FWall> Walls;
		std::vector<FOpening> Openings;
		std::vector<FFurniture> Furniture;
		FPoint PlayerStart;
		float WallThickness;
		float CeilingHeight;
	};

	/** Where a door leaf hangs. At zero swing it fills its opening; it turns about +Z at the hinge. */
	struct FDoorPlacement
	{
		FPoint Hinge;
		/** Direction from the hinge along the closed leaf: +X when true, +Y when false. */
		bool bRunsAlongX;
		float Width;
		float Height;
	};

	inline constexpr float DoorLeafThickness = 4.f;

	/** The 1+1 flat used as the first test environment. */
	FApartmentLayout MakeTestApartment();

	/** Solid wall pieces left over once the openings are cut out. */
	std::vector<FBlock> BuildWallBlocks(const FApartmentLayout& Layout);

	std::vector<FDoorPlacement> BuildDoors(const FApartmentLayout& Layout);
}
