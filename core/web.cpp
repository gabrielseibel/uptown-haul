// The bridge between the C++ game and the browser. Everything goes through plain float arrays.
#include "UptownScenery.h"
#include <emscripten.h>
using namespace uptown;
static Sim sim; static float st[256], ev[6 * 64]; static std::vector<float> buf[4]; static std::vector<int> idx;
static float* put(float* o, const V3& p, const Quat& q) { *o++ = float(p.x); *o++ = float(p.y); *o++ = float(p.z); *o++ = float(q.x); *o++ = float(q.y); *o++ = float(q.z); *o++ = float(q.w); return o; }
static void write() {
	const Sim& s = sim; const double head[] = {double(int(s.job)), s.time, s.money, s.houseHealth, s.p.x, s.p.y, s.p.z, s.v.x, s.v.y, s.v.z, s.q.x, s.q.y, s.q.z, s.q.w, s.steer, s.throttle, s.airTime, double(s.scraping), s.speed(), s.weight(), s.world.floatSpeed(s.p), s.targetDistance(), double(s.inTargetZone()), double(s.cowsAboard()), double(s.world.bridgeBroken), s.world.heightOf(s.p), double(s.grounded()), s.respawnTimer};
	float* o = st; for (double d : head) *o++ = float(d);
	o = st + 30; for (const Wheel& w : s.wheel) for (double d : {w.comp, std::fmod(w.spin, 2 * Pi), w.slip, double(w.ground), w.contact.x, w.contact.y, w.contact.z}) *o++ = float(d);
	put(st + 58, s.house.p, s.house.q); st[65] = float(s.cows.size()); o = st + 66; for (const Thing& c : s.cows) o = put(o, c.p, c.q);
	o = st + 108; for (const Thing& b : s.bales) o = put(o, b.p, b.q);
	o = st + 157; for (const Car& c : s.cars) { o = put(o, c.p, c.q); *o++ = float(c.colour); }
	int n = 0; for (const Event& e : s.events) if (n < 63) { float* q = ev + 1 + n++ * 5; q[0] = float(e.kind); q[1] = float(e.p.x); q[2] = float(e.p.y); q[3] = float(e.p.z); q[4] = float(e.power); } ev[0] = float(n);
}
extern "C" {
EMSCRIPTEN_KEEPALIVE float* state() { write(); return st; }
EMSCRIPTEN_KEEPALIVE float* events() { return ev; }
EMSCRIPTEN_KEEPALIVE void step(double dt, double gas, double brake, double steer, int hand, int autopilot) { sim.events.clear(); sim.step(dt, autopilot ? sim.autopilot(sim.job == Job::House ? 9.0 : 13.0, -1) : Input{gas, brake, steer, hand != 0}); write(); }
EMSCRIPTEN_KEEPALIVE void restart() { sim = Sim(); write(); }
EMSCRIPTEN_KEEPALIVE void job(int j) { sim.startJob(Job(j)); write(); }
EMSCRIPTEN_KEEPALIVE void respawn() { sim.respawn(); sim.events.clear(); write(); }
EMSCRIPTEN_KEEPALIVE void put_at(double th, double speed) { const World& w = sim.world; sim.place(World::roadX(th) - 1.8, th, World::roadH(th) + .1, w.at(World::roadX(th - .02), th - .02, 0) - w.at(World::roadX(th), th, 0)); sim.load(); sim.v = sim.fwd() * speed; for (Thing& c : sim.cows) c.v = sim.v; write(); }        // for pictures and tests
EMSCRIPTEN_KEEPALIVE double floor_at(double x, double y, double z) { const V3 p{x, y, z}; return sim.world.surface(p, sim.world.heightOf(p) + 1).h; }
EMSCRIPTEN_KEEPALIVE int build(int what, double x0, double x1, int nx, double t0, double t1, int nt) {
	const Scenery s(sim.world); if (what == 9) { buf[0].clear(); for (const Prop& p : s.props()) { buf[0].push_back(float(p.kind)); float t[7]; put(t, p.p, p.q); buf[0].insert(buf[0].end(), t, t + 7); buf[0].push_back(float(p.s)); } return int(buf[0].size() / 9); }
	const Mesh m = what == 0 ? s.ground(x0, x1, nx, t0, t1, nt) : what == 1 ? s.road() : what == 2 ? s.lines() : what == 3 ? s.deckTop() : what == 4 ? s.deckStone() : what == 5 ? s.cables() : what == 6 ? s.ropeBridge() : s.water();
	for (auto& b : buf) b.clear(); for (size_t i = 0; i < m.P.size(); i++) { for (double d : {m.P[i].x, m.P[i].y, m.P[i].z}) buf[0].push_back(float(d)); for (double d : {m.N[i].x, m.N[i].y, m.N[i].z}) buf[1].push_back(float(d)); buf[2].push_back(float(m.U[i])); buf[2].push_back(float(m.V[i])); }
	for (auto c : m.C) buf[3].push_back(float(c)); idx.assign(m.I.begin(), m.I.end()); return int(m.P.size());
}
EMSCRIPTEN_KEEPALIVE float* data(int k) { return buf[k].data(); }
EMSCRIPTEN_KEEPALIVE int* indices() { return idx.data(); }
EMSCRIPTEN_KEEPALIVE int index_count() { return int(idx.size()); }
}
