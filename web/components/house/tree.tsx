import { memo } from "react";
import { monthName, nextMonth, tally, type Room, type TimeOfDay } from "@/lib/house";
import { Cabin, SIGN } from "./cabin";
import { LOOKS } from "./looks";
import { Board, Ladder, Paper, Sky } from "./paper";
import { heightOf, place, type View } from "./parts";

type Enter = (key: string, from: Element) => void;

function Houses({ rooms, ground, grows, onEnter }: View & { grows: boolean; onEnter: Enter }) {
  const [nextX, nextY] = place(rooms.length, ground);
  return (
    <>
      {rooms.map((room, i) => {
        const [x, y] = place(i, ground);
        if (!i) return <Ladder key={room.key} from={[186, ground + 8]} to={[x + 50, y + 10]} />;
        const [belowX, belowY] = place(i - 1, ground);
        const side = i % 2 ? 1 : -1;
        return <Ladder key={room.key} from={[belowX + 62 * side, belowY - 60]} to={[x - 62 * side, y + 10]} />;
      })}
      {rooms.map((room, i) => {
        const [x, y] = place(i, ground);
        const cabin = <Cabin room={room} x={x} y={y} i={i} />;
        return (
          <g
            key={room.key}
            role="button"
            data-room={room.key}
            tabIndex={0}
            aria-label={`${monthName(room.key)}: ${tally(room.weeks.flat())}`}
            className="cursor-pointer"
            onClick={(e) => onEnter(room.key, e.currentTarget)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onEnter(room.key, e.currentTarget);
            }}
          >
            {cabin}
          </g>
        );
      })}
      {grows && (
        <>
          <Paper d={`M${nextX - 74} ${nextY}h148v12h-148z`} fill="var(--wood)" />
          <path
            d={`M${nextX - 56} ${nextY}v-58M${nextX + 56} ${nextY}v-44M${nextX - 60} ${nextY - 30}h70`}
            stroke="var(--wood-lit)"
            strokeWidth={7}
          />
          <Board x={nextX - 76} y={nextY + 16} w={152} h={26} fill={SIGN} r={5} />
          <text x={nextX} y={nextY + 34} fontSize={13} fontWeight={600} textAnchor="middle" fill="#13241b">
            {monthName(nextMonth(rooms.at(-1)!.key))} comes next
          </text>
        </>
      )}
    </>
  );
}

/** The tree as one drawing. The far one fits on the screen as a whole. The near one is as wide as the
 * screen and much taller. In both, a tap on a month's house goes in.
 * Only a tree that still `grows` has a place for the next month.
 * It is more than a thousand shapes, so it is only gone through again when something in it changes. */
export const Tree = memo(function Tree({ rooms, grows, look, near = false, onEnter }: { rooms: Room[]; grows: boolean; look: TimeOfDay; near?: boolean; onEnter: Enter }) {
  const { Sky: InSky, SkyLive, Back, Front, Live } = LOOKS[look];
  const height = heightOf(rooms.length);
  const view = { rooms, height, ground: height - 210 };
  const box = `0 0 390 ${height}`;
  return (
    <div className={near ? "tree tree-near" : "tree tree-far"} style={{ "--tall": height } as React.CSSProperties}>
      <div className="tree-in">
        <svg viewBox={box} aria-hidden="true">
          <Sky ground={view.ground} height={height} />
          <InSky {...view} />
        </svg>
        <div aria-hidden="true" className="tree-live">
          <SkyLive {...view} />
        </div>
        <svg viewBox={box} role="group" aria-label="Rooms by month">
          <Back {...view} />
          <Houses {...view} grows={grows} onEnter={onEnter} />
          <Front {...view} />
        </svg>
        <div aria-hidden="true" className="tree-live">
          <Live {...view} />
        </div>
      </div>
    </div>
  );
});
