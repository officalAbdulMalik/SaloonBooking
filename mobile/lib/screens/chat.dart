import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/photo.dart';
import '../widgets/ui.dart';
import 'bookings.dart';
import 'welcome.dart';

Future<void> openChat(BuildContext context, String salon) async {
  if (!await needSignIn(context) || !context.mounted) return;
  final nav = Navigator.of(context);
  try {
    final out = await App.read(context).act('chat-open', {'salon': salon});
    nav.push(MaterialPageRoute<void>(builder: (_) => ChatScreen(Uri.parse(out['to']).pathSegments.last)));
  } on Problem catch (e) {
    if (context.mounted) say(context, e.message);
  }
}

class ChatsScreen extends StatelessWidget {
  const ChatsScreen({super.key, this.side = 'customer'});
  final String side;
  @override
  Widget build(BuildContext context) => Load(
    'chats',
    query: {'side': side},
    every: const Duration(seconds: 15),
    frame: 'Back',
    make: (j) => listOf(j['chats'], (c) => (id: c['id'] as String, last: c['last'] as String? ?? '', at: DateTime.parse(c['at']), unread: c['unread'] == true || (c['unread'] is int && c['unread'] > 0), name: c['name'] as String? ?? '', photo: c['photo'] as String?)),
    builder: (context, list, _) => Sheet(bar: 'Back', title: 'Messages', gap: 0, tabs: side == 'salon' ? const WorkTabs(1) : const Tabs(4), children: [
      if (list.isEmpty) Empty('No messages yet', side == 'salon' ? 'When a customer writes to you, it shows up here.' : 'Open a salon and tap the speech bubble to ask them something.'),
      for (final c in list)
        InkWell(
          onTap: () => push(context, ChatScreen(c.id, side: side)),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: C.line))),
            child: Row(children: [
              Avatar(c.name.isEmpty ? 'A customer' : c.name, c.photo, size: 48),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(c.name.isEmpty ? 'A customer' : c.name, style: strong()), Text(c.last, maxLines: 1, overflow: TextOverflow.ellipsis, style: c.unread ? strong(15) : muted())])),
              const SizedBox(width: 8),
              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [Text(ago(c.at), style: muted(14)), if (c.unread) Semantics(label: 'Unread', child: const Padding(padding: EdgeInsets.only(top: 6), child: CircleAvatar(radius: 5, backgroundColor: C.open)))]),
            ]),
          ),
        ),
    ]),
  );
}

class ChatScreen extends StatefulWidget {
  const ChatScreen(this.id, {super.key, this.side = 'customer'});
  final String id, side;
  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

typedef _Said = ({String id, bool mine, String body, String? photo, String date, int min});

class _ChatScreenState extends State<ChatScreen> {
  final _text = TextEditingController();
  bool _busy = false;
  late final Session _s = App.read(context);
  @override
  void initState() { super.initState(); _s; }
  @override
  void dispose() {
    _text.dispose();
    _s.refreshMe().ignore(); // reading clears the unread count
    super.dispose();
  }

  Future<void> _send({bool picture = false}) async {
    final body = _text.text.trim();
    if (_busy || (body.isEmpty && !picture)) return;
    setState(() => _busy = true);
    try {
      final photo = picture ? await pickPhoto(size: 1400) : null;
      if (picture && photo == null) return;
      await _s.act(widget.side == 'salon' ? 'staff-chat-send' : 'chat-send', {'id': widget.id, 'body': body}, photo: photo);
      _text.clear();
    } on Problem catch (e) {
      if (mounted) say(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Load(
    'chat',
    query: {'id': widget.id, 'side': widget.side},
    every: const Duration(seconds: 5),
    frame: 'Messages',
    make: (j) => (name: j['name'] as String, photo: j['photo'] as String?, about: j['about'] as String, phone: j['phone'] as String? ?? '', today: j['today'] as String, next: j['next'] == null ? null : Visit.from(j['next']), messages: listOf<_Said>(j['messages'], (m) => (id: m['id'], mine: m['mine'], body: m['body'], photo: m['photo'], date: m['date'], min: m['min']))),
    builder: (context, d, _) {
      final list = d.messages.reversed.toList();
      return Scaffold(
        body: SafeArea(
          child: Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 8),
              child: Row(children: [
                RoundButton('left', 'Back', () => Navigator.maybePop(context)),
                const SizedBox(width: 8),
                Avatar(d.name, d.photo),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(d.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: strong(17)), if (d.about.isNotEmpty) Text(d.about, maxLines: 1, overflow: TextOverflow.ellipsis, style: muted(14))])),
                if (d.phone.isNotEmpty) RoundButton('phone', 'Call', () => launchUrl(Uri(scheme: 'tel', path: d.phone.replaceAll(' ', '')))),
              ]),
            ),
            if (d.next case final v?)
              Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 8), child: CardBox(color: C.sand, edge: C.sand, pad: 12, onTap: () => push(context, VisitScreen(v.ref)), child: Row(children: [const Ico('cal'), const SizedBox(width: 10), Expanded(child: Text.rich(TextSpan(children: [TextSpan(text: '${weekdayName(v.date)}, ${clock(v.start)}', style: strong(15)), TextSpan(text: ', ${lower(v.title)}', style: plain(15))]), maxLines: 1, overflow: TextOverflow.ellipsis)), const Ico('right')]))),
            Expanded(
              child: list.isEmpty
                  ? Center(child: Padding(padding: const EdgeInsets.all(30), child: Text('Say hello. ${widget.side == 'salon' ? 'They get an email too.' : 'The salon usually answers the same day.'}', textAlign: TextAlign.center, style: muted(16))))
                  : ListView.builder(
                      reverse: true,
                      padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
                      itemCount: list.length,
                      itemBuilder: (context, i) {
                        final m = list[i], day = i == list.length - 1 || list[i + 1].date != m.date;
                        return Column(crossAxisAlignment: m.mine ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
                          if (day) Center(child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text(m.date == d.today ? 'Today' : longDay(m.date), style: muted(14)))),
                          if (m.photo != null)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 10),
                              child: Semantics(
                                button: true,
                                child: GestureDetector(
                                  onTap: () => push(context, _Picture(m.photo!)),
                                  child: ClipRRect(borderRadius: BorderRadius.circular(14), child: SizedBox(width: 150, height: 190, child: Pic(m.photo, label: 'Photo from ${m.mine ? 'you' : d.name}'))),
                                ),
                              ),
                            ),
                          if (m.body.isNotEmpty) Semantics(
                            label: '${m.mine ? 'You' : d.name}, ${clock(m.min)}',
                            child: Container(
                              margin: const EdgeInsets.only(bottom: 10),
                              constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .78),
                              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
                              decoration: BoxDecoration(color: m.mine ? C.ink : C.ground, borderRadius: BorderRadius.circular(14).copyWith(bottomRight: m.mine ? const Radius.circular(4) : null, bottomLeft: m.mine ? null : const Radius.circular(4))),
                              child: Text(m.body, style: plain(16, m.mine ? Colors.white : C.ink)),
                            ),
                          ),
                        ]);
                      },
                    ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 14),
              decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))),
              child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                RoundButton('plus', 'Send a photo', () => _send(picture: true), size: 50, bg: C.ground),
                const SizedBox(width: 8),
                Expanded(child: Semantics(label: 'Message', child: TextField(controller: _text, minLines: 1, maxLines: 5, maxLength: 2000, textCapitalization: TextCapitalization.sentences, decoration: InputDecoration(hintText: 'Write to ${widget.side == 'salon' ? first(d.name) : d.name}', fillColor: C.ground, counterText: '')))),
                const SizedBox(width: 10),
                RoundButton('right', 'Send', _send, bg: _busy ? C.muted : C.open, color: Colors.white, size: 50),
              ]),
            ),
          ]),
        ),
      );
    },
  );
}

/// One photo, filling the screen. Pinch to look closer.
class _Picture extends StatelessWidget {
  const _Picture(this.path);
  final String path;
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: C.ink,
    body: Stack(fit: StackFit.expand, children: [
      Positioned.fill(child: InteractiveViewer(maxScale: 5, child: Image.network(App.read(context).asset(path), fit: BoxFit.contain, semanticLabel: 'Photo'))),
      SafeArea(child: Align(alignment: Alignment.topLeft, child: Padding(padding: const EdgeInsets.all(20), child: RoundButton('x', 'Close', () => Navigator.pop(context))))),
    ]),
  );
}
