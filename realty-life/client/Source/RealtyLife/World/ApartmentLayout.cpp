#include "World/ApartmentLayout.h"

namespace RealtyLife
{
	namespace
	{
		FBlock WallBlock(const FWall& Wall, float Thickness, float From, float To, float Bottom, float Top)
		{
			const float Half = Thickness / 2.f;
			if (Wall.RunsAlongX())
			{
				return {{Wall.X1 + From, Wall.Y1 - Half, Bottom}, {Wall.X1 + To, Wall.Y1 + Half, Top}};
			}
			return {{Wall.X1 - Half, Wall.Y1 + From, Bottom}, {Wall.X1 + Half, Wall.Y1 + To, Top}};
		}
	}

	FApartmentLayout MakeTestApartment()
	{
		constexpr float Full = 270.f;
		constexpr float Railing = 110.f;
		constexpr float DoorTop = 205.f;
		constexpr float SwitchZ = 110.f;

		//   y
		//  850 +--------------------+
		//      |      Balcony       |
		//  700 +------------[ ]-----+---------------+
		//      |    Living room     |    Bedroom    |
		//      |                    |               |
		//  300 +----------+-[ ]-----+[ ]-+----------+
		//      | Kitchen [ ]     Hall   [ ] Bathroom|
		//    0 +----------+--------------+----------+
		//      0         300       550  700        1000  x
		FApartmentLayout Layout;
		Layout.WallThickness = 15.f;
		Layout.CeilingHeight = Full;
		Layout.PlayerStart = {430.f, 110.f, 0.f};

		Layout.Rooms = {
			{"Hall", 300.f, 0.f, 700.f, 300.f, {500.f, 8.f, SwitchZ}, true},
			{"Kitchen", 0.f, 0.f, 300.f, 300.f, {292.f, 230.f, SwitchZ}, true},
			{"Bathroom", 700.f, 0.f, 1000.f, 300.f, {708.f, 230.f, SwitchZ}, true},
			{"Living room", 0.f, 300.f, 550.f, 700.f, {320.f, 308.f, SwitchZ}, true},
			{"Bedroom", 550.f, 300.f, 1000.f, 700.f, {700.f, 308.f, SwitchZ}, true},
			{"Balcony", 0.f, 700.f, 550.f, 850.f, {300.f, 708.f, SwitchZ}, false},
		};

		Layout.Walls = {
			/* 0 south          */ {0.f, 0.f, 1000.f, 0.f, Full},
			/* 1 west           */ {0.f, 0.f, 0.f, 700.f, Full},
			/* 2 east           */ {1000.f, 0.f, 1000.f, 700.f, Full},
			/* 3 north          */ {0.f, 700.f, 1000.f, 700.f, Full},
			/* 4 middle         */ {0.f, 300.f, 1000.f, 300.f, Full},
			/* 5 kitchen-hall   */ {300.f, 0.f, 300.f, 300.f, Full},
			/* 6 hall-bathroom  */ {700.f, 0.f, 700.f, 300.f, Full},
			/* 7 living-bedroom */ {550.f, 300.f, 550.f, 700.f, Full},
			/* 8 balcony west   */ {0.f, 700.f, 0.f, 850.f, Railing},
			/* 9 balcony north  */ {0.f, 850.f, 550.f, 850.f, Railing},
			/* 10 balcony east  */ {550.f, 700.f, 550.f, 850.f, Railing},
		};

		Layout.Openings = {
			// Doors
			{5, 105.f, 90.f, 0.f, DoorTop, true},
			{6, 105.f, 90.f, 0.f, DoorTop, true},
			{4, 350.f, 90.f, 0.f, DoorTop, true},
			{4, 580.f, 90.f, 0.f, DoorTop, true},
			{3, 350.f, 90.f, 0.f, DoorTop, true},
			// Windows
			{1, 90.f, 120.f, 100.f, 210.f, false},
			{1, 420.f, 180.f, 90.f, 220.f, false},
			{2, 120.f, 60.f, 150.f, 210.f, false},
			{2, 420.f, 180.f, 90.f, 220.f, false},
			{3, 700.f, 180.f, 90.f, 220.f, false},
		};

		Layout.Furniture = {
			{"Kitchen counter", {{8.f, 8.f, 0.f}, {200.f, 68.f, 90.f}}, EFinish::White},
			{"Fridge", {{205.f, 8.f, 0.f}, {265.f, 73.f, 185.f}}, EFinish::Metal},
			{"Kitchen table", {{20.f, 215.f, 0.f}, {120.f, 290.f, 75.f}}, EFinish::Wood},
			{"Bathtub", {{922.f, 20.f, 0.f}, {992.f, 190.f, 55.f}}, EFinish::White},
			{"Sink", {{790.f, 8.f, 0.f}, {850.f, 53.f, 85.f}}, EFinish::White},
			{"Toilet", {{900.f, 230.f, 0.f}, {992.f, 270.f, 48.f}}, EFinish::White},
			{"Sofa", {{60.f, 310.f, 0.f}, {270.f, 400.f, 80.f}}, EFinish::Fabric},
			{"Coffee table", {{110.f, 470.f, 0.f}, {220.f, 530.f, 46.f}}, EFinish::Wood},
			{"TV unit", {{60.f, 650.f, 0.f}, {240.f, 692.f, 50.f}}, EFinish::Wood},
			{"Bed", {{790.f, 480.f, 0.f}, {992.f, 640.f, 55.f}}, EFinish::Fabric},
			{"Wardrobe", {{780.f, 308.f, 0.f}, {960.f, 368.f, 220.f}}, EFinish::Wood},
		};
		return Layout;
	}

	std::vector<FBlock> BuildWallBlocks(const FApartmentLayout& Layout)
	{
		const float Half = Layout.WallThickness / 2.f;
		std::vector<FBlock> Blocks;
		const auto Add = [&](const FWall& Wall, float From, float To, float Bottom, float Top)
		{
			if (To > From && Top > Bottom)
			{
				Blocks.push_back(WallBlock(Wall, Layout.WallThickness, From, To, Bottom, Top));
			}
		};

		for (int Index = 0; Index < static_cast<int>(Layout.Walls.size()); ++Index)
		{
			const FWall& Wall = Layout.Walls[Index];
			// Extending both ends by half the thickness fills the corners.
			float Cursor = -Half;
			for (const FOpening& Opening : Layout.Openings)
			{
				if (Opening.WallIndex != Index)
				{
					continue;
				}
				const float End = Opening.Start + Opening.Width;
				Add(Wall, Cursor, Opening.Start, 0.f, Wall.Height);
				Add(Wall, Opening.Start, End, 0.f, Opening.Bottom);
				Add(Wall, Opening.Start, End, Opening.Top, Wall.Height);
				Cursor = End;
			}
			Add(Wall, Cursor, Wall.Length() + Half, 0.f, Wall.Height);
		}
		return Blocks;
	}

	std::vector<FDoorPlacement> BuildDoors(const FApartmentLayout& Layout)
	{
		std::vector<FDoorPlacement> Doors;
		for (const FOpening& Opening : Layout.Openings)
		{
			if (!Opening.bIsDoor)
			{
				continue;
			}
			const FWall& Wall = Layout.Walls[Opening.WallIndex];
			const bool bAlongX = Wall.RunsAlongX();
			const FPoint Hinge = {
				bAlongX ? Wall.X1 + Opening.Start : Wall.X1,
				bAlongX ? Wall.Y1 : Wall.Y1 + Opening.Start,
				Opening.Bottom,
			};
			Doors.push_back({Hinge, bAlongX, Opening.Width, Opening.Top - Opening.Bottom});
		}
		return Doors;
	}
}
