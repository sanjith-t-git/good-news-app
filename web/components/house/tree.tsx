import { monthName, nextMonth, tally, type Room, type TimeOfDay } from "@/lib/house";
import { Cabin, SIGN } from "./cabin";
import { LOOKS } from "./looks";
import { Board, Ladder, Paper, Sky } from "./paper";
import { heightOf, place, type View } from "./parts";

type Enter = (key: string, from: Element) => void;

function Houses({ rooms, ground, onEnter }: View & { onEnter?: Enter }) {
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
        if (!onEnter) return <g key={room.key}>{cabin}</g>;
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
  );
}

/** The tree as one drawing. With `onEnter` it is the close one, as wide as the screen and much
 * taller, and its houses can be tapped. Without, all of it fits on the screen. */
export function Tree({ rooms, look, onEnter }: { rooms: Room[]; look: TimeOfDay; onEnter?: Enter }) {
  const { Sky: InSky, SkyLive, Back, Front, Live } = LOOKS[look];
  const height = heightOf(rooms.length);
  const view = { rooms, height, ground: height - 210 };
  const box = `0 0 390 ${height}`;
  return (
    <div className={onEnter ? "tree tree-near" : "tree tree-far"} style={{ "--tall": height } as React.CSSProperties}>
      <div className="tree-in">
        <svg viewBox={box} aria-hidden="true">
          <Sky ground={view.ground} height={height} />
          <InSky {...view} />
        </svg>
        <div aria-hidden="true" className="tree-live">
          <SkyLive {...view} />
        </div>
        <svg viewBox={box} role={onEnter && "group"} aria-label={onEnter && "Rooms by month"} aria-hidden={!onEnter || undefined}>
          <Back {...view} />
          <Houses {...view} onEnter={onEnter} />
          <Front {...view} />
        </svg>
        <div aria-hidden="true" className="tree-live">
          <Live {...view} />
        </div>
      </div>
    </div>
  );
}
