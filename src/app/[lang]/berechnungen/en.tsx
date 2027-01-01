import { ExternalLink } from "@/app/components/ExternalLink";
import { isOnSnow, ratesNothing, ratesOnlyAvalanche } from "@/lib/activities";
import { CARRY_M } from "@/lib/conditions/rating";
import { en } from "@/lib/i18n/en";
import { MIN_SHARED_KM, NEAR_KM } from "@/lib/notices/crossing";
import { MAX_REPORTS, REPORT_DAYS } from "@/lib/reports/recent";
import { MAX_AGE_DAYS, MAX_ELEVATION_M, MAX_KM } from "@/lib/snow/stations";
import { MISSING_CANTONS } from "@/lib/sources/bafu-zones/cantons";
import { MIN_HUT_M } from "@/lib/sources/swissnames/place";
import {
  MAX_NEAREST_STOP_WALK_MIN,
  MAX_STOP_WALK_MIN,
  MIN_WALK_SAVED_MIN,
  MAX_NEXT_STOP_DISTANCE_M,
  MAX_STOP_CLIMB_M,
  MAX_STOP_DISTANCE_M,
  STOP_THERE_M,
} from "@/lib/tours/imported";
import { PACE } from "@/lib/walks/network";
import { END_KM, END_STOP_KM, LOCAL_NAME_KM, MAX_GAP_KM, ON_ROUTE_KM, TOP_ABOVE_M } from "@/lib/tours/named-places";
import { MAX_ENDS_KM, ON_PATHS, ON_SNOW, SAME_TRAIL_SHARE, VARIANT_SHARE } from "@/lib/tours/same-tour";
import { SUN_SOURCE } from "@/lib/tours/sources";
import { MAX_ON_MAP } from "@/lib/tours/variant-group";
import { HUBS, HUBS_PER_STOP } from "@/lib/travel/hubs";
import { ORIGINS } from "@/lib/travel/origins";
import { clockTime } from "@/lib/travel/stop";
import { LIGHTNING_RADIUS_KM, MAX_ICE_DAYS, THUNDERSTORM_LPI } from "@/lib/weather/day";
import { ALPINE, calculationParts, hour, ICE, SKI } from "./parts";

// The page in English. Same content as the other languages' files here; keep them in step.

const { number, where, Limits, Scale, More } = calculationParts(en, {
  activities: {
    skitouring: "ski tours",
    snowshoeing: "snowshoe tours",
    winter_hiking: "winter hikes",
    cross_country_skiing: "cross-country trails",
    hiking: "hikes",
    via_ferrata: "via ferrata tours",
    mountaineering: "high alpine tours",
    rock_climbing: "rock climbs",
    ice_climbing: "ice climbs",
    cycling: "cycling tours",
    mountain_biking: "mountain bike tours",
  },
  more: "More about it",
  table: {
    limits: "Limits",
    activity: "Activity",
    fair: "fair",
    poor: "poor",
    noLimit: "no limit",
    notRated: (activities) => `Not rated for ${activities}.`,
    meaning: "What the values mean",
    onTour: "On the tour",
  },
  moreThan: (value) => `more than ${value}`,
  from: (value) => `${value} or more`,
  under: (value) => `less than ${value}`,
  andColder: (value) => `${value} and colder`,
  anyPrecipitation: "0.1 mm/h or more",
  possibleThunderstorm: "above 0 J/kg",
  fog: "visibility below 1 km",
  iceDays: (from, to) => `${from} to ${to} ice days`,
  fewerIceDays: (value) => `fewer than ${value} ice days`,
  level: (value) => `level ${value}`,
  fromLevel: (value) => `level ${value} or higher`,
});

export const title = "How Gipfelfenster calculates";
export const description =
  "How Gipfelfenster calculates the travel time by public transport and rates the weather, snow and avalanche danger of each tour: what the values mean, limits and sources.";
export const updated = "As of December 2026";

export function Content() {
  const { travel, weather, avalanche } = SKI;
  return (
    <>
      <section>
        <h2>In short</h2>
        <p>
          Gipfelfenster rates the weather and the conditions of every tour on every day: good, fair or poor. It compares
          the values of the forecast and the avalanche bulletin with limits that depend on the activity and are listed
          below. You can filter by these ratings.
        </p>
        <ul>
          <li>
            <strong>Good:</strong> No value is fair or poor. For an experienced person, the values suggest no
            difficulties.
          </li>
          <li>
            <strong>Fair:</strong> At least one value is fair, none is poor. The values aren&apos;t ideal, but an
            experienced person can usually still do the tour.
          </li>
          <li>
            <strong>Poor:</strong> At least one value is poor.
          </li>
        </ul>
        <p>
          The worst value over all waypoints counts, in the morning and in the afternoon. The source of the values and
          their time are below the tour&apos;s table.
        </p>
        <p>
          The symbol on the map shows the worse of the two ratings or, if one is missing, the other. Select a tour to
          see both.
        </p>
        <p>
          The limits are rules of thumb based on weather services, the SLF and mountain sports sources. They aren&apos;t
          scientifically verified and don&apos;t suit every tour, every person and every day.
        </p>
        <p>
          <strong>Good doesn&apos;t mean safe.</strong> The rating considers neither the terrain, the steepness of the
          slopes and the difficulty of the route nor your experience and the conditions on site. Forecasts can be wrong.
          The rating doesn&apos;t replace your own planning or your judgment on site: you decide whether and how you do
          a tour.
        </p>
      </section>

      <section>
        <h2>Which tours you see</h2>
        <p>
          Unless you choose otherwise, you see the tours that meet both points; you find the others under “
          {en.filters.advanced}”:
        </p>
        <ul>
          <li>
            <strong>Stop:</strong> The start and the end have a stop at most {MAX_STOP_WALK_MIN} minutes away on foot,
            or at most {number(MAX_STOP_DISTANCE_M / 1000)} km in a straight line. If the straight line is longer than{" "}
            {number(STOP_THERE_M)} m, that stop may be at most {number(MAX_STOP_CLIMB_M)} m higher or lower; its walk
            may take at most {MAX_NEAREST_STOP_WALK_MIN} minutes. The nearest one counts, unless another one is more
            than {MIN_WALK_SAVED_MIN} minutes quicker on foot. This walking time only serves to choose, with{" "}
            {number(PACE.km)} km, {PACE.upM} m up or {PACE.downM} m down an hour. The day doesn&apos;t matter.
          </li>
          <li>
            <strong>Connection:</strong> There is a connection there and back on this day.
          </li>
        </ul>
        <p>
          With “{en.tour.ends.descent}”, the source describes another descent but doesn&apos;t draw it: the end
          isn&apos;t known. Only the chosen day is rated, even if a tour takes several according to its source.
        </p>
        <p>
          If a tour lacks a value, you only see it without the filter for it. Exception: {where(ratesOnlyAvalanche)}{" "}
          without an <a href="#lawinengefahr">avalanche bulletin</a>, and for the filter “{en.filters.conditions}”{" "}
          {where(ratesNothing)}.
        </p>
      </section>

      <section>
        <h2 id="reisezeit">Travel time</h2>
        <p>
          The travel time is the sum of the shortest journey there and the shortest journey back by public transport
          from the chosen stop, or from {ORIGINS[0].name} if you choose none, by the timetable and without delays:
        </p>
        <ul>
          <li>
            <strong>Journey there:</strong> the shortest connection to the stop at the start, arriving by{" "}
            {clockTime(travel.arriveBy)}.
          </li>
          <li>
            <strong>Journey back:</strong> the shortest connection from the stop at the end, leaving between{" "}
            {clockTime(travel.leaveFrom)} and {travel.leaveByAfterSunset} minutes after sunset there.
          </li>
          <li>
            <strong>Stop:</strong> chosen as above. If it has no suitable connection on this day, the next one within{" "}
            {number(MAX_NEXT_STOP_DISTANCE_M / 1000)} km in a straight line counts.
          </li>
          <li>
            <strong>Walk:</strong> not included. If the stop is more than {number(STOP_THERE_M)} m away on foot, the
            tour&apos;s page has the distance, ascent and descent of the fastest way, calculated on the roads and paths
            of swissTLM3D (swisstopo), the same in summer and winter. Ways across glaciers and closures are missing
            there. Without a known way, it has the straight line.
          </li>
          <li>
            <strong>Sunrise and sunset:</strong> at the start and the end, calculated with the equations of{" "}
            <ExternalLink href={SUN_SOURCE.url}>NOAA</ExternalLink> for a flat horizon, to about a minute. Behind
            mountains, the sun comes later and goes earlier.
          </li>
        </ul>
        <p>
          If a tour leads to another place, the direction in which its waypoints are listed applies. There is no travel
          time if the start or the end isn&apos;t known or has no stop nearby, or if the stop is missing from the
          timetable data, mostly with chairlifts and seasonal buses. Gipfelfenster doesn&apos;t estimate how long the
          tour takes: you decide whether the time in between is enough. Times and distance from the source are on the
          tour&apos;s page, unchanged; the distance is also in the list and the filters. The ratings use neither.
        </p>
        <p>
          For {where((profile) => profile.withBike === true)}, only connections that take bikes count, as the timetable
          states it. Where it states nothing, trains count, and PostBuses if there is space; for other buses, trams,
          cable cars and ships, the tour&apos;s page says that it isn&apos;t stated. Whether a reservation may be
          required follows SBB&apos;s rule for the date on the InterCity lines, and otherwise the timetable, which
          doesn&apos;t tell days apart.
        </p>
        <p>
          <strong>{en.surface.heading}:</strong> For FEDRO&apos;s hiking, cycling and mountain bike routes,
          Gipfelfenster calculates from its path network how many kilometers are on which surface. Rides by boat, bus or
          lift don&apos;t count. Single trails are marked only on mountain bike tours and don&apos;t count as unpaved.
        </p>
        <More>
          <p>If several connections are equally short, the latest one counts.</p>
          <p>
            Every night, Gipfelfenster calculates the connections from {HUBS.length} large stations. If you start from
            another stop, it puts the journey together from two parts: from your stop to one of the {HUBS_PER_STOP} of
            these stations that you reach fastest, and, after changing there, on to the tour. The journey back works the
            other way around. The travel time can therefore be longer than with the fastest connection, but never
            shorter. The links to the SBB timetable show the actual connections.
          </p>
        </More>
      </section>

      <section>
        <h2>Grade</h2>
        <p>
          The grade comes from the tour&apos;s source. Ski tours, snowshoe tours and hikes (T1 to T6) use the scales of
          the SAC, mountain bike tours the Singletrail scale (S0 to S5). Gipfelfenster converts other scales. The
          hardest tours can be harder than the converted grade:
        </p>
        <ul>
          <li>
            <strong>Hiking in Switzerland (Wanderland):</strong> easy = T1, medium = T2. Obstacle-free trails are always
            T1, as their grade is meant for wheelchairs. You can filter by it in the advanced filters.
          </li>
          <li>
            <strong>Mountain biking in Switzerland (Mountainbikeland):</strong> easy = S0, medium = S1, difficult = S2.
          </li>
          <li>
            <strong>Signposted snowshoe trails:</strong> easy = WT1, medium = WT2, difficult = WT3.
          </li>
          <li>
            <strong>Camptocamp, snowshoe tours:</strong> R1 to R5 = WT1 to WT5.
          </li>
          <li>
            <strong>Camptocamp, mountain bike tours:</strong> V1 to V5 = S0 to S4.
          </li>
        </ul>
        <p>
          Cross-country trails have SchweizMobil&apos;s level: easy up to 8 km and 100 m of ascent, medium up to 16 km
          and 200 m, otherwise difficult. It says nothing about technique and isn&apos;t the color on the signs.
        </p>
        <p>
          Cycling tours have SchweizMobil&apos;s fitness level too, by length and ascent. There is none for technique.
        </p>
        <p>If the source gives no grade:</p>
        <ul>
          <li>
            <strong>Signposted winter hiking trails:</strong> There is no grade filter for them.
          </li>
          <li>
            <strong>Via ferratas (K1 to K6):</strong> OpenStreetMap&apos;s grade applies, without “+” and “-”. If a via
            ferrata has several parts, the hardest one mostly counts.
          </li>
        </ul>
        <More>
          <p>
            There is no official conversion for Camptocamp&apos;s mountain bike scale. Gipfelfenster relies on the
            descriptions of both scales. V5 covers S4 and S5; Gipfelfenster takes S4. Camptocamp grades the route as a
            whole; short sections can be harder.
          </p>
          <p>
            The conversion for Wanderland and Mountainbikeland follows SwitzerlandMobility&apos;s handbook
            “Schwierigkeitsgrade Langsamverkehr” (2020). In Wanderland, “medium” covers T2 and T3; Gipfelfenster takes
            T2. Difficult Mountainbikeland routes can, as an exception, have sections with S3.
          </p>
          <p>
            The handbook names no SAC grades for the signposted snowshoe trails. Gipfelfenster relies on its
            descriptions: easy is not steep and usually not dangerous, medium is moderately steep and partly exposed,
            difficult is often steep and exposed. WT1 and WT2 are equally steep, but according to the SAC only WT1 is
            free of avalanche danger. “Easy” doesn&apos;t say so, so such a trail can also be WT2.
          </p>
          <p>
            There is no official conversion for Camptocamp&apos;s snowshoe scale either. By its descriptions, R2 is up
            to about 20° steep and not marked, R3 steeper, R4 from 30° and R5 from about 35°. For R2, the SAC&apos;s
            tours to the same summits are about as often WT2 as WT3.
          </p>
        </More>
      </section>

      <section>
        <h2>Tours from several sources</h2>
        <p>
          A tour from several sources is listed only once, with the values and waypoints of the official source
          (swisstopo and SAC or SwitzerlandMobility) and the reports from Camptocamp. The links to all sources are on
          its page under “{en.tour.sections.sources}”.
        </p>
        <More>
          <p>
            Gipfelfenster calculates whether two entries are the same tour from the drawn routes: both must be at most{" "}
            {ON_PATHS.km * 1000} m apart over at least {ON_PATHS.share * 100}% of their length. If the tour ends
            elsewhere than it starts, the two starts and the two ends must also be at most {number(MAX_ENDS_KM)} km
            apart each. Tours without a drawn route can therefore appear twice.
          </p>
          <p>
            For ski and snowshoe tours, both entries must lead to the same summit. As tracks in the snow differ more
            from each other, it is enough there if the routes are at most {ON_SNOW.km * 1000} m apart over at least{" "}
            {ON_SNOW.share * 100}% of their length.
          </p>
          <p>
            Some signposted snowshoe and winter hiking trails share long parts of their way. Two of them only count as
            the same tour if they match over at least {SAME_TRAIL_SHARE * 100}% of their length.
          </p>
          <p>
            If several tours lead to the same target, their pages refer to each other under “
            {en.tour.sections.moreRoutes}”, even if they start in different places or come from different sources. The
            target is the waypoint that the title names, otherwise the highest summit, pass or hut. They are numbered by
            grade, the easiest first, and with the same grade from west to east by their start. At most {MAX_ON_MAP} of
            them are shown first, the same as on the map; the others appear with “Show all”. For rock and ice climbs,
            the others at the same place are under “{en.tour.sections.moreClimbs}”.
          </p>
          <p>
            Under “{en.tour.sections.previousStages}”, a tour&apos;s page lists the tours of the same type that end
            where it starts, and under “{en.tour.sections.nextStages}” those that start where it ends. A tour there and
            back can also end at its target, or only lead down from there; a tour that ends elsewhere only counts in the
            described direction. This applies at a hut, a summit or a pass without a stop within {number(STOP_THERE_M)}{" "}
            m and at the tour&apos;s target, not in a village or at a station, as too many tours start there. The
            neighboring stages of a signposted route are always there. Variants of the tour and climbs aren&apos;t. The
            map shows at most {MAX_ON_MAP} of each; if there are more, you choose which below the table. You decide
            whether it can be done in one day.
          </p>
          <p>
            Signposted hikes, winter hikes, cycling and mountain bike tours only have such a target if they aren&apos;t
            a stage and their title names a summit, a pass or a hut. Otherwise they are variants if they share a large
            part of the way, for example if one starts in the valley and the other at the top station: the one must
            follow the other over at least {VARIANT_SHARE.shorter * 100}% of its length, and the other the one over at
            least {VARIANT_SHARE.longer * 100}%. The same route in the opposite direction isn&apos;t one of them.
          </p>
        </More>
      </section>

      <section>
        <h2>Table of the waypoints</h2>
        <p>
          For each waypoint, the table shows the weather in the morning and in the afternoon and the conditions of the
          day, with the values that count for the activity. Fair and poor values are colored and bold.
        </p>
        <More>
          <p>
            The waypoints are in the order in which you do the tour: along the route, where the source has drawn it.
            Otherwise the order is estimated: the shortest way from the start over all waypoints, on to the other end if
            the tour ends elsewhere, and back to the start for a round tour. A waypoint beyond a ridge can therefore be
            in the wrong place.
          </p>
          <p>The waypoints come from the names on swisstopo&apos;s national map, by the same rules for all sources:</p>
          <ul>
            <li>
              <strong>Start and end:</strong> swisstopo&apos;s name, if it is the same place: a hut, a summit or a pass
              within {END_KM * 1000} m, a stop or a lift within {END_STOP_KM * 1000} m. If the place has several names
              there, the one that the source uses applies, otherwise the official one. If swisstopo doesn&apos;t know
              the place, the source&apos;s name applies. If it gives none, the name of the hut, the stop or the local
              name at that place applies.
            </li>
            <li>
              <strong>On the way:</strong> summits, passes, huts, inns (from {number(MIN_HUT_M)} m of elevation) and
              lifts, at most {ON_ROUTE_KM * 1000} m beside the route and at about its elevation. Huts beyond the border
              that swisstopo doesn&apos;t know come from OpenStreetMap, their elevations from swisstopo&apos;s elevation
              model.
            </li>
            <li>
              <strong>Highest point:</strong> if the route climbs more than {TOP_ABOVE_M} m above all other waypoints,
              if possible with a local name within {LOCAL_NAME_KM * 1000} m.
            </li>
            <li>
              <strong>Gaps:</strong> If the route is more than {MAX_GAP_KM} km away from every waypoint, a stop or a
              local name is added there.
            </li>
          </ul>
          <p>
            Camptocamp names waypoints of its own, including crags, waterfalls, lakes, bisses (irrigation channels) and
            local names. If swisstopo knows the same summit, pass or hut, swisstopo&apos;s name and elevation apply. The
            targets of the SAC&apos;s tours are named this way too. Tours without a drawn route only have
            Camptocamp&apos;s waypoints.
          </p>
          <p>
            Gipfelfenster calculates the highest point of the tours from Wanderland, Veloland and Mountainbikeland from
            the elevation profile.
          </p>
          <p>
            Camptocamp sometimes doesn&apos;t count the ascent from the start that Gipfelfenster shows, but from a hut,
            a top station or the end of a road. If it is more than 150 m and more than 20% smaller than the height from
            the start to the highest point, a note at the value says from where it is probably counted. Gipfelfenster
            derives this from the lowest point of the route, the linked huts and swisstopo&apos;s place names. The given
            value stays unchanged, also for filters and sorting.
          </p>
          <p>
            For the ski and snowshoe tours from swisstopo and the SAC, only the target is given with its elevation. It
            is where one of the routes to it passes the official place with this name, otherwise where the elevation
            fits. The title often names the start and the end, such as “Von Schwarzsee nach Jaun”: the place counts if
            the route starts there or if its elevation fits the given ascent. Otherwise it is the end of the drawn route
            that best fits the given elevation gain. If neither fits, the start stays unknown. The elevations along the
            route come from swisstopo&apos;s elevation model swissALTIRegio. Ascent and descent are always the given
            ones.
          </p>
          <p>
            For {where(isOnSnow)}, the table also shows fresh snow and measured snow depths, without rating them (see{" "}
            <a href="#gemessene-schneehoehe">Measured snow depth and fresh snow</a>).
          </p>
        </More>
      </section>

      <section>
        <h2>Weather</h2>
        <p>
          The weather during the day is rated, from {hour(weather.from)} to {hour(weather.to)}, for high alpine tours
          from {hour(ALPINE.weather.from)}, as they start at night: in the morning (until {hour(weather.split)}) and in
          the afternoon, at every waypoint of the tour. Clouds alone don&apos;t count.
        </p>
        <More>
          <p>
            The forecast comes from MeteoSwiss&apos;s weather models ICON-CH1 and ICON-CH2, for each point from the
            nearest model cell of similar elevation, with the temperature converted to the point&apos;s elevation. It
            doesn&apos;t know single ridges and gullies: on site it can be windier, colder or wetter.
          </p>
        </More>

        <h3 id="gewitter">Thunderstorm</h3>
        <p>
          Gipfelfenster recognizes thunderstorms by the model&apos;s lightning potential, the highest within{" "}
          {LIGHTNING_RADIUS_KM} km of the point. On {where((profile) => profile.weatherLimits.thunderstorm === "fair")}{" "}
          you can turn back before a thunderstorm; on{" "}
          {where((profile) => profile.weatherLimits.thunderstorm === "poor")} you can&apos;t quickly get away from a
          wire rope, a face or a ridge.
        </p>
        <Scale
          value="Lightning potential"
          rows={[
            ["0 J/kg", "The model sees no thunderstorm."],
            ["above 0 J/kg", "A thunderstorm is possible, at the point or nearby."],
            [
              `${number(THUNDERSTORM_LPI)} J/kg or more`,
              "A thunderstorm is likely, with lightning, hail and storm gusts.",
            ],
          ]}
        />
        <Limits of="thunderstorm" />
        <More>
          <p>
            The lightning potential (in J/kg) measures how much energy a thundercloud has to separate electric charge:
            from the updraft and the ice, graupel and water in the cloud. The highest nearby counts, because the model
            often places thunderstorm cells a few kilometers off and because even a thunderstorm nearby is dangerous.
            From {number(THUNDERSTORM_LPI)} J/kg a thunderstorm is likely, and the weather is poor for every activity
            that rates thunderstorms. For {where((profile) => profile.weatherLimits.thunderstorm === null)},
            thunderstorms don&apos;t count: they are rare in winter, and their precipitation counts anyway.
          </p>
        </More>

        <h3 id="niederschlag">Precipitation</h3>
        <p>
          The wettest hour counts, rain or snow. Any precipitation makes the weather fair at best; for{" "}
          {where((profile) => profile.weatherLimits.rainMmH?.poor === 0)} it makes it poor: wet rock, wet ice and wet
          wire ropes are slippery, and snow covers holds and crevasses.
        </p>
        <Scale
          value="wettest hour"
          rows={[
            ["0.1 mm/h", "A few drops or drizzle; as snow a few flakes."],
            ["0.5 mm/h", "Light rain: your jacket is wet after an hour. As snow it fills the track."],
            ["1 mm/h", "Moderate rain: without rain gear you are soaked in an hour."],
            ["2 mm/h", "Heavy rain: paths turn into streams."],
            ["5 mm/h or more", "Torrential rain, mostly in a shower or thunderstorm."],
          ]}
        />
        <Limits of="precipitation" />
        <More>
          <p>Precipitation counts from 0.1 mm in an hour, even a short shower.</p>
        </More>

        <h3 id="boeen">Gusts</h3>
        <p>The strongest gust counts. On a wire rope, on rock and on ice, gusts are a problem sooner than on foot.</p>
        <Scale
          value="strongest gust"
          rows={[
            ["20 to 30 km/h", "Noticeable, your hood flaps."],
            ["30 to 40 km/h", "Unpleasant on ridges."],
            ["40 to 50 km/h", "Gusts throw you off balance."],
            ["50 to 60 km/h", "Walking is hard, dangerous on ridges."],
            ["over 60 km/h", "Gusts can knock you over."],
          ]}
        />
        <Limits of="gusts" />

        <h3 id="windchill">Wind chill</h3>
        <p>Wind chill says how cold the air feels on the skin in the wind. The coldest value counts.</p>
        <Scale
          value="Wind chill"
          rows={[
            ["5 to 0 °C", "Your fingers go numb on cold rock."],
            ["0 to −10 °C", "Cold: unpleasant without a hat and gloves."],
            ["−10 to −20 °C", "Very cold: breaks get short, and there is a risk of frostbite if you stay out long."],
            ["−20 to −28 °C", "Face and fingers need protection."],
            ["below −28 °C", "Unprotected skin can freeze in 10 to 30 minutes."],
          ]}
        />
        <Limits of="windChill" />
        <More>
          <p>
            Gipfelfenster calculates the wind chill index that MeteoSwiss and the Canadian weather service use too, from
            the temperature and the wind at a height of 10 m. The details on frostbite come from the Canadian weather
            service.
          </p>
        </More>

        <h3 id="waerme">Heat</h3>
        <p>The warmest hour counts, except for high alpine tours: it is rarely that warm up there.</p>
        <Scale
          value="warmest hour"
          rows={[
            ["26 °C or more", "Strenuous on the ascent, you need a lot of water."],
            ["30 °C or more", "A hot day by MeteoSwiss's definition: heat exhaustion is a risk on long ascents."],
            ["35 °C or more", "Heatstroke is a risk."],
          ]}
        />
        <Limits of="heat" />

        <h3 id="nebel">Fog</h3>
        <p>
          Visibility below 1 km without precipitation counts as fog. It matters where you have to find the way, not on
          rock or on an icefall.
        </p>
        <Limits of="fog" />
      </section>

      <section>
        <h2>Conditions</h2>
        <p>Depending on the activity, snow, wet ground, the cold of the days before and the avalanche danger count.</p>

        <h3 id="schneehoehe">Snow depth</h3>
        <p>
          The forecast snow depth in the morning ({hour(weather.from)}) counts at every point of the tour. For{" "}
          {where((profile) => profile.snow?.kind === "need")}, you need snow: the thinnest place counts, low down on the
          tour as fair at worst. For {where((profile) => profile.snow?.kind === "hazard")}, snow is an obstacle: the
          deepest place counts.
        </p>
        <Scale
          value="Snow depth"
          rows={[
            ["1 to 5 cm", "Paths and rock are dusted, holds and footholds covered."],
            ["10 cm", "The path is snowed in, steep grass gets treacherous."],
            ["15 to 25 cm", "Hard going on foot; just enough with snowshoes, stony on skis."],
            ["25 to 50 cm", "Fine on skis, stones stick out in windblown places."],
            ["50 cm or more", "Enough snow for skis, mostly in windblown places too."],
          ]}
        />
        <Limits of="snow" />
        <More>
          <p>
            The thinnest place is often a windblown summit. Up to {CARRY_M} m above the lowest waypoint, too little snow
            makes the conditions fair at worst, never poor: you often carry your skis or snowshoes for a while until the
            snow starts. Higher up it counts in full, also at a top station. If no start is known, it counts in full
            everywhere. For {where((profile) => profile.snow === null)}, the snow depth isn&apos;t rated: glaciers and
            snowfields always have snow, and icefalls need cold, not snow.
          </p>
          <p>
            For {where((profile) => profile.snow?.kind === "shown")}, the table shows the snow depth but doesn&apos;t
            rate it: the trails are groomed, and the forecast says nothing about the state they are in.
          </p>
        </More>

        <h3 id="nasser-untergrund">Wet ground</h3>
        <p>
          What counts is how much it rained before {hour(weather.from)}: the rain of the last 24 hours and half of the
          rain of the 24 hours before, at the place with the most rain. Snow only counts for the snow depth.
        </p>
        <Scale
          value="Rain before"
          rows={[
            ["1 mm", "A shower: rock is damp in places, dry after a few hours of sun."],
            ["3 to 5 mm", "A few hours of rain: paths are muddy, roots and slabs slippery, cracks wet."],
            ["10 to 15 mm", "A day of rain: steep grass is slippery, cracks seep for a day or longer."],
            ["25 mm or more", "Torrential rain: paths are soaked, streams high."],
          ]}
        />
        <Limits of="wetGround" />
        <More>
          <p>
            The value is calculated from MeteoSwiss&apos;s forecast, at every start, pass, summit, hut and crag of the
            tour. How fast rock, paths and roots dry depends on sun, wind and aspect. Gipfelfenster doesn&apos;t know
            them, so the limits are cautious.
          </p>
          <p>
            Gipfelfenster takes the rain of the days before from its earlier calculation, as MeteoSwiss keeps forecasts
            for only 24 hours. If it is missing, such as for a new waypoint, a note below the table says that the wet
            ground isn&apos;t rated, or only by the last 24 hours.
          </p>
        </More>

        <h3 id="kaelteperiode">Cold spell</h3>
        <p>
          An icefall needs cold: ice forms in about a week of frost and lasts as long as the frost does; a thaw makes it
          rotten. The ice days in a row before the tour count, at every waterfall and crag of the tour. An ice day is 24
          hours in which it stayed below 0 °C every hour.
        </p>
        <Scale
          value="Ice days in a row"
          rows={[
            ["0 to 1", "It thawed recently: the ice is rotten or missing."],
            ["2 to 3", "The ice is thin or only recovering."],
            ["4 to 6", "The ice is growing."],
            [`${MAX_ICE_DAYS}`, "A week of frost: the ice has grown."],
          ]}
        />
        <Limits of="coldSpell" />
        <More>
          <p>
            The ice days are counted back from {hour(ICE.weather.from)} on the day of the tour, at most {MAX_ICE_DAYS},
            by MeteoSwiss&apos;s forecast for the elevation of the waterfall. Only waterfalls and crags count, as that
            is where the ice is; it is often colder at the summit and warmer at the start. If a tour has neither a
            waterfall nor a crag as a waypoint, such as an ice gully to a summit, the cold spell isn&apos;t rated.
          </p>
          <p>
            Here too, the days before come from the earlier calculation. If it doesn&apos;t go back far enough yet, the
            table shows “≥” before the number, and below {ICE.coldSpell.goodFromDays} days a note below the table says
            that the cold spell isn&apos;t rated.
          </p>
          <p>
            The value is rough: Gipfelfenster doesn&apos;t know the sun, the amount of water and the cold in the gorge.
          </p>
        </More>

        <h3 id="lawinengefahr">Avalanche danger</h3>
        <p>
          For today and tomorrow, the danger level of the SLF&apos;s avalanche bulletin counts, which the SLF gives for
          the whole region, at every point of the tour and never lower. If the tour is in several regions, the highest
          level counts. There is no bulletin for later days.
        </p>
        <p>
          For {where(ratesOnlyAvalanche)}, only the avalanche danger counts for the conditions. Without a bulletin for
          the day or the place they aren&apos;t rated, and the filter “{en.filters.conditions}” doesn&apos;t hide the
          tours. That doesn&apos;t mean that the avalanche danger is low.
        </p>
        <p>
          For {where(ratesNothing)}, the conditions are never rated: according to SchweizMobil, the trails lead through
          terrain safe from avalanches and are closed in case of danger. Whether one is open and groomed is on its page
          on SchweizMobil. Instead of a rating stands the forecast snow depth at the waypoint with the least, without
          machine-made snow.
        </p>
        <Scale
          value="Danger level"
          rows={[
            ["1 low", "Avalanches mostly only on very steep slopes."],
            ["2 moderate", "Most tours are possible; caution on steep slopes in the core zones."],
            [
              "3 considerable",
              "Most fatal avalanche accidents happen here; it takes experience and a careful choice of slopes.",
            ],
            ["4 high, 5 very high", "Avoid avalanche terrain."],
          ]}
        />
        <Limits of="avalanche" />
        <p className="mt-2">
          Good doesn&apos;t mean safe: many avalanche accidents happen at level 2 too. You can assess the slopes along
          your route with the SLF&apos;s{" "}
          <ExternalLink href="https://www.whiterisk.ch" messages={en}>
            White Risk
          </ExternalLink>{" "}
          and{" "}
          <ExternalLink href="https://www.skitourenguru.ch" messages={en}>
            Skitourenguru
          </ExternalLink>
          .
        </p>
        <More>
          <p>
            The SLF publishes the bulletin at 17:00 for the next day, with a forecast for the day after, and updates it
            at 8:00.
          </p>
          <ul>
            <li>
              <strong>Region:</strong> Every point of the tour in Switzerland is in one of the SLF&apos;s 149 warning
              regions. For points abroad the SLF gives no level; there it doesn&apos;t count.
            </li>
            <li>
              <strong>Core zone:</strong> The bulletin names the elevations and aspects where the danger is greatest.
              Gipfelfenster doesn&apos;t check whether the tour passes there: most tours have no exact route. The core
              zones are in the bulletin, linked at the waypoints.
            </li>
            <li>
              <strong>Forecast for the day after:</strong> It only names dry and wet avalanches, without elevations and
              aspects. Its level counts.
            </li>
            <li>
              <strong>Morning and afternoon:</strong> If the bulletin gives two levels in spring, the higher one counts.
            </li>
            <li>
              <strong>Why level {avalanche.poorFrom} is poor:</strong> Whether you are safe at considerable danger
              depends on the choice of slopes, and Gipfelfenster doesn&apos;t know how steep the slopes are. The rating
              doesn&apos;t replace an assessment with the whole bulletin, the map and on site.
            </li>
          </ul>
        </More>

        <h3 id="gemessene-schneehoehe">Measured snow depth and fresh snow</h3>
        <p>
          For {where(isOnSnow)}, the table below the waypoints refers to the measuring stations of the SLF and
          MeteoSwiss nearby. There you find the measured snow depth. The table also shows the fresh snow of the last 24
          hours. Neither is rated; you can check the forecast with them.
        </p>
        <More>
          <p>
            Each waypoint lists the nearest station that is at most {MAX_KM} km away in a straight line and at most{" "}
            {MAX_ELEVATION_M} m higher or lower. If a station fits several waypoints, it is listed at the nearest one.
            Measurements older than {MAX_AGE_DAYS} days don&apos;t count. The station&apos;s linked page says when it
            was measured.
          </p>
          <p>
            The automatic stations measure continuously, the observers at the manual stations once in the morning;
            MeteoSwiss publishes these values one to two days later. The measurement applies to a flat, sheltered site
            at the station, not to the day you search for. Fresh snow increases the avalanche danger.
          </p>
        </More>

        <h3 id="tourenberichte">Tour reports</h3>
        <p>
          Under “{en.tour.sections.reports}” are the last {MAX_REPORTS} reports on the route on Camptocamp, even if they
          are years old; if the route has more, “{en.tour.reports.showAll}” shows them. Nothing in them is rated.
        </p>
        <More>
          <p>
            For each you see the date, the given grade, converted to the tour&apos;s scale, and, if there is one, the
            rating of the conditions. It applies to the day of the report, not to today. Under “{en.filters.advanced}”
            you can show only tours with a report from the last {REPORT_DAYS} days.
          </p>
        </More>
      </section>

      <section>
        <h2 id="sperrungen">Closures</h2>
        <p>
          For {where((profile) => profile.closuresOn.length > 0)}, Gipfelfenster shows the closures that FEDRO (the
          Federal Roads Office) and the cantons report on hiking trails, cycling and mountain bike routes: with a
          barrier icon next to the title, with the text of the report on the tour&apos;s page and as a dashed line on
          the map. They don&apos;t count for the rating. Tours closed along their route without a reported detour are
          listed only if you ask for them (advanced filters). The reports can be incomplete; what is signposted on site
          applies.
        </p>
        <More>
          <ul>
            <li>
              <strong>Which tours:</strong> A closure belongs to a tour if the tour&apos;s route follows the closed
              section for at least {number(MIN_SHARED_KM * 1000)} m and is at most {number(NEAR_KM * 1000)} m beside it;
              if the section is shorter, over most of it. If the route only crosses it, it doesn&apos;t count. If there
              is no route, Gipfelfenster only checks the waypoints. Closures on mountain bike routes only count for
              mountain bike tours, those on cycling routes, including closed pass roads, for cycling and mountain bike
              tours.
            </li>
            <li>
              <strong>Which days:</strong> If the report names a first and a last day, it only appears during this time,
              otherwise always, such as with “until further notice”. Whether a section is only closed on working days is
              only in the text of the report.
            </li>
            <li>
              <strong>Detour:</strong> “{en.closures.withDetour}” appears where the report contains one.
              swisstopo&apos;s linked map shows where it goes.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="schiessen">Military firing</h2>
        <p>
          If a tour leads through the danger zone of a firing range of the Swiss Armed Forces, its page shows whether
          there is firing on the chosen day, with the times and the firing notice. On days with firing there are
          crosshairs next to the title, and the zone is red on the map. This doesn&apos;t count for the rating either
          and doesn&apos;t hide any tour: when and where you can pass, such as during breaks in the firing, is in the
          firing notice.
        </p>
        <More>
          <ul>
            <li>
              <strong>Which tours:</strong> all whose route leads through a danger zone, even for a short stretch, or
              that have a waypoint in it. If there is no route, only the waypoints count.
            </li>
            <li>
              <strong>Which days:</strong> The Armed Forces publish the firing notices for about the next 10 days.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="wildruhezonen">Wildlife rest zones and game reserves</h2>
        <p>
          For {where(isOnSnow)}, the tour&apos;s page shows which wildlife rest zones and federal game reserves the
          route leads through, with the rule and the protected season in the words of the source, which has none in
          English. During the protected season they are orange on the map. They don&apos;t count for the rating and
          don&apos;t hide any tour. Gipfelfenster doesn&apos;t say whether you may pass through a zone: the marked ways
          are on the linked federal map, and cleared roads and winter hiking trails are missing from the data.
        </p>
        <More>
          <ul>
            <li>
              <strong>Which zones:</strong> all that the route leads through, even for a short stretch, or that a
              waypoint is in. If there is no route, only the waypoints count.
            </li>
            <li>
              <strong>Which days:</strong> Outside the protected season there is only one line. If the source describes
              the season in words, such as “16.12. bis Ende Skisaison” (until the end of the ski season), the zone
              always appears.
            </li>
            <li>
              <strong>Which cantons:</strong> The rest zones of the cantons {MISSING_CANTONS.join(", ")} are not
              included, because data is missing or may not be passed on. A tour can therefore lead through a zone there
              without its page saying so.
            </li>
          </ul>
        </More>
      </section>
    </>
  );
}
