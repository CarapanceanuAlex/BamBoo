// The server sends kilometres unrounded.
String distanceAway(num km) =>
    km < 1 ? 'Less than 1 km away' : '${km.round()} km away';
