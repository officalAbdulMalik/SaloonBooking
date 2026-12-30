/// The shapes the server answers with. See src/lib/mobile.ts.
library;

typedef Json = Map<String, dynamic>;
List<T> listOf<T>(dynamic list, T Function(Json) make) => [for (final x in list as List? ?? const []) make(x as Json)];

class Span {
  const Span(this.start, this.end);
  Span.from(Json j) : this(j['start'] as int, (j['end'] as num).toInt());
  final int start, end;
  int get minutes => end - start;
  static Span? maybe(dynamic j) => j == null ? null : Span.from(j as Json);
}

/// A stretch of a visit. While colour develops the stylist's hands are free.
class Part {
  Part.from(Json j) : label = j['label'], developing = j['kind'] == 'dev', minutes = j['min'];
  final String label;
  final bool developing;
  final int minutes;
}

class Line {
  Line.from(Json j) : name = j['name'], cents = j['cents'];
  final String name;
  final int cents;
}

class Face {
  Face.from(Json j) : id = j['id'], name = j['name'], title = j['title'] ?? '', photo = j['photo'];
  final String id, name, title;
  final String? photo;
}

class Place {
  Place.from(Json j) : slug = j['slug'], name = j['name'], area = j['area'], address = j['address'], phone = j['phone'], about = j['about'], photo = j['photo'], cancelHours = j['cancelHours'];
  final String slug, name, area, address, phone, about;
  final String? photo;
  final int cancelHours;
}

class Deposit {
  Deposit.from(Json j) : status = j['status'], cents = j['cents'], url = j['url'], held = j['held'], back = j['back'], keep = j['keep'];
  final String status, url;

  /// Paid, still with the salon, and gone back to the card. [keep] is the most a late cancellation can cost.
  final int cents, held, back, keep;
}

class Visit {
  Visit.from(Json j)
    : ref = j['ref'], status = j['status'], title = j['title'], note = j['note'], date = j['date'],
      start = j['start'], end = (j['end'] as num).toInt(), startsAt = DateTime.parse(j['startsAt']), endsAt = DateTime.parse(j['endsAt']),
      totalCents = j['totalCents'], depositCents = j['depositCents'], deposit = j['deposit'] == null ? null : Deposit.from(j['deposit']), heldUntil = j['heldUntil'],
      upcoming = j['upcoming'], canChange = j['canChange'], reviewed = j['reviewed'], tipCents = j['tipCents'], canTip = j['canTip'],
      lines = listOf(j['lines'], Line.from), serviceIds = List<String>.from(j['serviceIds']),
      salon = Place.from(j['salon']), stylist = Face.from(j['stylist']);
  final String ref, status, title, note, date;
  final int start, end, totalCents, depositCents, tipCents;
  final int? heldUntil;
  final DateTime startsAt, endsAt;
  final Deposit? deposit;
  final bool upcoming, canChange, reviewed, canTip;
  final List<Line> lines;
  final List<String> serviceIds;
  final Place salon;
  final Face stylist;
  int get paidCents => deposit?.held ?? 0;

  /// The whole price was, or will be, paid online.
  bool get inFull => depositCents >= totalCents && depositCents > 0;
}

/// A salon in search results, with every start that would work that day.
class Found {
  Found.from(Json j)
    : slug = j['slug'], name = j['name'], area = j['area'], photo = j['photo'], rating = (j['rating'] as num?)?.toDouble(),
      cents = j['fromCents'], serviceId = j['serviceId'], minutes = j['minutes'], starts = List<int>.from(j['starts']);
  final String slug, name, area, serviceId;
  final String? photo;
  final double? rating;
  final int cents, minutes;
  final List<int> starts;
  List<Span> get pieces => piecesOf(starts, minutes);
}

/// The green pieces on the day line: every minute covered by at least one visit that would fit.
List<Span> piecesOf(List<int> starts, int minutes) {
  final out = <Span>[];
  for (final s in starts) {
    if (out.isNotEmpty && s <= out.last.end) {
      out.last = Span(out.last.start, s + minutes);
    } else {
      out.add(Span(s, s + minutes));
    }
  }
  return out;
}

class MenuItem {
  MenuItem.from(Json j) : id = j['id'], name = j['name'], category = j['category'], cents = j['cents'], minutes = j['minutes'];
  final String id, name, category;
  final int cents, minutes;
}

class Look {
  Look.from(Json j) : key = j['key'], name = j['name'], group = j['group'], photo = j['photo'], pos = j['pos'], about = j['about'], service = j['service'], minutes = j['min'], cents = j['fromCents'];
  final String key, name, group, photo, pos, about, service;
  final int minutes, cents;
}

class OpenDay {
  OpenDay.from(Json j) : date = j['date'], pieces = listOf(j['pieces'], Span.from);
  final String date;
  final List<Span> pieces;
}

/// One stylist's day, and the starts that fit on it.
class ChairDay {
  ChairDay.from(Json j) : face = Face.from(j), hours = Span.maybe(j['hours']), starts = List<int>.from(j['starts']), pieces = listOf(j['pieces'], Span.from);
  final Face face;
  final Span? hours;
  final List<int> starts;
  final List<Span> pieces;
}

class Choice {
  Choice.from(Json j) : date = j['date'], chairs = listOf(j['chairs'], ChairDay.from);
  final String date;
  final List<ChairDay> chairs;
}

class Offer {
  Offer.from(Json j) : start = j['start'], until = DateTime.now().add(Duration(seconds: j['secondsLeft']));
  final int start;
  final DateTime until;
}

/// A place on a salon's waitlist, with an offer once a gap opens.
class Waiting {
  Waiting.from(Json j)
    : id = j['id'], date = j['date'], from = j['from'], to = j['to'], service = j['service'], cents = j['cents'], minutes = j['minutes'],
      salon = Place.from(j['salon']), offer = j['offer'] == null ? null : Offer.from(j['offer']);
  final String id, date, service;
  final int from, to, cents, minutes;
  final Place salon;
  final Offer? offer;
}

class Work {
  Work.from(Json j) : salon = j['salon'], owner = j['role'] == 'owner';
  final String salon;
  final bool owner;
}

class Invite {
  Invite.from(Json j) : id = j['id'], salon = j['salon'], photo = j['photo'], stylist = j['as'];
  final String id, salon, stylist;
  final String? photo;
}

class Me {
  Me.from(Json j)
    : name = j['name'], email = j['email'], phone = j['phone'], area = j['area'], photo = j['photo'], hair = Map<String, dynamic>.from(j['hair']), prefs = Map<String, dynamic>.from(j['prefs']),
      looks = j['looks'], salons = j['salons'], toReview = j['toReview'], unread = j['unread'], work = j['work'] == null ? null : Work.from(j['work']), invites = listOf(j['invites'], Invite.from);
  final String name, email, phone, area;
  final String? photo;
  final Json hair, prefs;
  final int looks, salons, toReview, unread;
  final Work? work;
  final List<Invite> invites;
}

class Config {
  Config.from(Json j)
    : firebaseKey = j['firebaseKey'], emulator = j['firebaseEmulator'], demo = j['demo'], site = j['site'], today = j['today'],
      looks = listOf(j['looks'], Look.from), lookGroups = List<String>.from(j['lookGroups']), reviewTags = List<String>.from(j['reviewTags']),
      services = List<String>.from(j['services']), areas = List<String>.from(j['areas']);
  final String? firebaseKey, emulator;
  final bool demo;
  final String site, today;
  final List<Look> looks;
  final List<String> lookGroups, reviewTags, services, areas;
}
