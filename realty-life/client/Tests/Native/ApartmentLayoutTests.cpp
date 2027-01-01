#include "World/ApartmentLayout.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <deque>
#include <string>
#include <utility>
#include <vector>

using namespace RealtyLife;

namespace
{
	int Failures = 0;

	void Check(bool bCondition, const std::string& Description)
	{
		if (!bCondition)
		{
			++Failures;
			std::printf("FAIL: %s\n", Description.c_str());
		}
	}

	bool Overlaps(const FBlock& A, const FBlock& B)
	{
		return A.Min.X < B.Max.X && B.Min.X < A.Max.X && A.Min.Y < B.Max.Y && B.Min.Y < A.Max.Y &&
			A.Min.Z < B.Max.Z && B.Min.Z < A.Max.Z;
	}

	/** Swing: 0 closed, +1 opened 90 degrees towards +Z rotation, -1 the other way. */
	FBlock DoorLeaf(const FDoorPlacement& Door, int Swing)
	{
		constexpr float Half = DoorLeafThickness / 2.f;
		const bool bLeafAlongX = (Swing == 0) == Door.bRunsAlongX;
		// Rotating +X by +90 degrees gives +Y; rotating +Y by +90 degrees gives -X.
		const float Sign = Swing == 0 ? 1.f : static_cast<float>(Door.bRunsAlongX ? Swing : -Swing);
		const float Tip = Sign * Door.Width;
		const FPoint H = Door.Hinge;
		if (bLeafAlongX)
		{
			return {{H.X + std::min(0.f, Tip), H.Y - Half, H.Z}, {H.X + std::max(0.f, Tip), H.Y + Half, H.Z + Door.Height}};
		}
		return {{H.X - Half, H.Y + std::min(0.f, Tip), H.Z}, {H.X + Half, H.Y + std::max(0.f, Tip), H.Z + Door.Height}};
	}

	/** Flood fill of every position a player's capsule can walk to from the player start. */
	class FWalkableArea
	{
	public:
		FWalkableArea(const FApartmentLayout& Layout, std::vector<FBlock> Obstacles)
		{
			for (const FFurniture& Item : Layout.Furniture)
			{
				Obstacles.push_back(Item.Block);
			}
			for (const FBlock& Wall : BuildWallBlocks(Layout))
			{
				Obstacles.push_back(Wall);
			}
			std::erase_if(Obstacles, [](const FBlock& Block)
				{ return Block.Max.Z <= FAgent::StepHeight || Block.Min.Z >= 2.f * FAgent::HalfHeight; });

			std::vector<bool> Visited(Size * Size, false);
			std::deque<std::pair<int, int>> Queue;
			const auto Visit = [&](int X, int Y)
			{
				if (X < 0 || Y < 0 || X >= Size || Y >= Size || Visited[Y * Size + X])
				{
					return;
				}
				Visited[Y * Size + X] = true;
				const float WorldX = ToWorld(X), WorldY = ToWorld(Y);
				if (std::none_of(Obstacles.begin(), Obstacles.end(),
						[&](const FBlock& Block) { return Touches(Block, WorldX, WorldY); }))
				{
					Reached.push_back({WorldX, WorldY, 0.f});
					Queue.emplace_back(X, Y);
				}
			};
			Visit(ToCell(Layout.PlayerStart.X), ToCell(Layout.PlayerStart.Y));
			while (!Queue.empty())
			{
				const auto [X, Y] = Queue.front();
				Queue.pop_front();
				Visit(X + 1, Y);
				Visit(X - 1, Y);
				Visit(X, Y + 1);
				Visit(X, Y - 1);
			}
		}

		bool Contains(const FRoom& Room) const
		{
			return std::any_of(Reached.begin(), Reached.end(), [&](const FPoint& P) { return IsIn(Room, P); });
		}

		/** Whether a player standing in the room can reach the target with their hand. */
		bool CanReachFrom(const FRoom& Room, const FPoint& Target) const
		{
			return std::any_of(Reached.begin(), Reached.end(), [&](const FPoint& P)
				{ return IsIn(Room, P) && std::hypot(P.X - Target.X, P.Y - Target.Y) <= 120.f; });
		}

		bool EscapesBuilding() const
		{
			return std::any_of(Reached.begin(), Reached.end(), [](const FPoint& P)
				{ return P.X < 0.f || P.Y < 0.f || P.X > 1000.f || P.Y > 850.f || (P.X > 550.f && P.Y > 700.f); });
		}

	private:
		static constexpr int Size = 260;
		static constexpr float CellSize = 5.f;
		static constexpr float Origin = -150.f;

		static float ToWorld(int Cell) { return Origin + static_cast<float>(Cell) * CellSize; }
		static int ToCell(float World) { return static_cast<int>(std::lround((World - Origin) / CellSize)); }

		static bool IsIn(const FRoom& Room, const FPoint& P)
		{
			return P.X > Room.MinX && P.X < Room.MaxX && P.Y > Room.MinY && P.Y < Room.MaxY;
		}

		static bool Touches(const FBlock& Block, float X, float Y)
		{
			const float DX = X - std::clamp(X, Block.Min.X, Block.Max.X);
			const float DY = Y - std::clamp(Y, Block.Min.Y, Block.Max.Y);
			return DX * DX + DY * DY < FAgent::Radius * FAgent::Radius;
		}

		std::vector<FPoint> Reached;
	};

	std::vector<FBlock> Leaves(const std::vector<FDoorPlacement>& Doors, int Swing)
	{
		std::vector<FBlock> Result;
		for (const FDoorPlacement& Door : Doors)
		{
			Result.push_back(DoorLeaf(Door, Swing));
		}
		return Result;
	}

	void TestWallCutting()
	{
		FApartmentLayout Layout{};
		Layout.WallThickness = 10.f;
		Layout.Walls = {{0.f, 0.f, 400.f, 0.f, 300.f}};
		Layout.Openings = {{0, 50.f, 90.f, 0.f, 200.f, true}, {0, 250.f, 100.f, 90.f, 210.f, false}};
		const std::vector<FBlock> Blocks = BuildWallBlocks(Layout);

		float Volume = 0.f;
		for (const FBlock& B : Blocks)
		{
			Volume += (B.Max.X - B.Min.X) * (B.Max.Y - B.Min.Y) * (B.Max.Z - B.Min.Z);
		}
		Check(Volume == (410.f * 300.f - 90.f * 200.f - 100.f * 120.f) * 10.f, "openings remove exactly their own volume");

		const FBlock DoorHole = {{50.f, -5.f, 0.f}, {140.f, 5.f, 200.f}};
		const FBlock WindowHole = {{250.f, -5.f, 90.f}, {350.f, 5.f, 210.f}};
		for (const FBlock& B : Blocks)
		{
			Check(!Overlaps(B, DoorHole) && !Overlaps(B, WindowHole), "wall pieces stay out of the openings");
		}
	}

	void TestPlanIsConsistent(const FApartmentLayout& Layout)
	{
		const std::vector<FBlock> Walls = BuildWallBlocks(Layout);
		std::vector<float> LastEnd(Layout.Walls.size(), 0.f);
		for (const FOpening& Opening : Layout.Openings)
		{
			const FWall& Wall = Layout.Walls[Opening.WallIndex];
			Check(Opening.Start >= LastEnd[Opening.WallIndex] && Opening.Start + Opening.Width <= Wall.Length() &&
					Opening.Top < Wall.Height,
				"openings fit inside their wall, in order, without overlapping");
			LastEnd[Opening.WallIndex] = Opening.Start + Opening.Width;
		}
		for (size_t A = 0; A < Layout.Furniture.size(); ++A)
		{
			const FFurniture& Item = Layout.Furniture[A];
			for (const FBlock& Wall : Walls)
			{
				Check(!Overlaps(Item.Block, Wall), std::string(Item.Name) + " is not inside a wall");
			}
			for (size_t B = A + 1; B < Layout.Furniture.size(); ++B)
			{
				Check(!Overlaps(Item.Block, Layout.Furniture[B].Block),
					std::string(Item.Name) + " does not overlap " + Layout.Furniture[B].Name);
			}
		}
	}

	void TestLightSwitchesAreOnWalls(const FApartmentLayout& Layout)
	{
		const std::vector<FBlock> Walls = BuildWallBlocks(Layout);
		for (const FRoom& Room : Layout.Rooms)
		{
			const FPoint P = Room.LightSwitch;
			const FBlock Plate = {{P.X - 1.f, P.Y - 1.f, P.Z - 1.f}, {P.X + 1.f, P.Y + 1.f, P.Z + 1.f}};
			Check(std::any_of(Walls.begin(), Walls.end(), [&](const FBlock& W) { return Overlaps(W, Plate); }),
				std::string(Room.Name) + " light switch is mounted on a wall");
		}
	}

	void TestDoors(const FApartmentLayout& Layout)
	{
		const std::vector<FDoorPlacement> Doors = BuildDoors(Layout);
		const std::vector<FBlock> Walls = BuildWallBlocks(Layout);
		Check(Doors.size() == 5, "one door per door opening");

		for (size_t Index = 0; Index < Doors.size(); ++Index)
		{
			const std::string Name = "door " + std::to_string(Index);
			Check(Doors[Index].Height > 2.f * FAgent::HalfHeight, Name + " is tall enough to walk through");
			const FBlock Closed = DoorLeaf(Doors[Index], 0);
			Check(std::none_of(Walls.begin(), Walls.end(), [&](const FBlock& W) { return Overlaps(W, Closed); }),
				Name + " fits its opening when closed");

			for (const int Swing : {-1, 1})
			{
				// The part of the swept quarter circle beyond the wall, conservatively as a square.
				const FDoorPlacement& Door = Doors[Index];
				const FBlock Leaf = DoorLeaf(Door, Swing);
				FBlock Swept = Leaf;
				(Door.bRunsAlongX ? Swept.Max.X : Swept.Max.Y) = Door.bRunsAlongX ? Door.Hinge.X + Door.Width : Door.Hinge.Y + Door.Width;
				for (const FFurniture& Item : Layout.Furniture)
				{
					Check(!Overlaps(Swept, Item.Block), Name + " does not swing into " + Item.Name);
				}
			}
		}
	}

	void TestNavigation(const FApartmentLayout& Layout)
	{
		const std::vector<FDoorPlacement> Doors = BuildDoors(Layout);

		const FWalkableArea Closed(Layout, Leaves(Doors, 0));
		for (const FRoom& Room : Layout.Rooms)
		{
			const bool bIsStart = std::string(Room.Name) == "Hall";
			Check(Closed.Contains(Room) == bIsStart, std::string(Room.Name) + " is sealed off while all doors are closed");
		}

		// Doors open away from the player, so an open leaf may stand on either side of the wall.
		for (const int Swing : {-1, 1})
		{
			const FWalkableArea Open(Layout, Leaves(Doors, Swing));
			const std::string Suffix = Swing > 0 ? " (doors opened one way)" : " (doors opened the other way)";
			for (const FRoom& Room : Layout.Rooms)
			{
				Check(Open.Contains(Room), std::string(Room.Name) + " can be walked into" + Suffix);
				Check(Open.CanReachFrom(Room, Room.LightSwitch), std::string(Room.Name) + " light switch is within reach" + Suffix);
			}
			Check(!Open.EscapesBuilding(), "players cannot leave the building" + Suffix);
		}
	}
}

int main()
{
	const FApartmentLayout Layout = MakeTestApartment();
	TestWallCutting();
	TestPlanIsConsistent(Layout);
	TestLightSwitchesAreOnWalls(Layout);
	TestDoors(Layout);
	TestNavigation(Layout);
	std::printf(Failures == 0 ? "All apartment layout checks passed\n" : "%d checks failed\n", Failures);
	return Failures == 0 ? 0 : 1;
}
