import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import Home from './pages/Home';

// Each page in its own file, downloaded when first opened (the home page comes with the app).
const Archive = lazy(() => import('./pages/Archive'));
const BossBattle = lazy(() => import('./pages/BossBattle'));
const BossSelect = lazy(() => import('./pages/BossSelect'));
const FreePlay = lazy(() => import('./pages/FreePlay'));
const GamesHub = lazy(() => import('./pages/GamesHub'));
const GuessYear = lazy(() => import('./pages/GuessYear'));
const HigherLower = lazy(() => import('./pages/HigherLower'));
const Jlpt = lazy(() => import('./pages/Jlpt'));
const JlptBook = lazy(() => import('./pages/JlptBook'));
const JlptAllGrammar = lazy(() => import('./pages/JlptAllGrammar'));
const NameThemAll = lazy(() => import('./pages/NameThemAll'));
const RailRush = lazy(() => import('./pages/RailRush'));
const StickFight = lazy(() => import('./pages/StickFight'));
const MemoryPairs = lazy(() => import('./pages/MemoryPairs'));
const OddOneOut = lazy(() => import('./pages/OddOneOut'));
const Crossroads = lazy(() => import('./pages/Crossroads'));
const Summit = lazy(() => import('./pages/Summit'));
const Shop = lazy(() => import('./pages/Shop'));
const Casino = lazy(() => import('./pages/Casino'));
const Album = lazy(() => import('./pages/Album'));
const Account = lazy(() => import('./pages/Account'));
const Trades = lazy(() => import('./pages/Trades'));
const Rarities = lazy(() => import('./pages/Rarities'));
const Friends = lazy(() => import('./pages/Friends'));
const WhoAmI = lazy(() => import('./pages/WhoAmI'));
const CurveClash = lazy(() => import('./pages/CurveClash'));
const FranchiseWordle = lazy(() => import('./pages/FranchiseWordle'));
const JapaneseWordle = lazy(() => import('./pages/JapaneseWordle'));
const ToTheLast = lazy(() => import('./pages/ToTheLast'));
const JlptElements = lazy(() => import('./pages/JlptElements'));
const JlptElementsName = lazy(() => import('./pages/JlptElementsName'));
const JlptPhrases = lazy(() => import('./pages/JlptPhrases'));
const JlptKeys = lazy(() => import('./pages/JlptKeys'));
const JlptKeysName = lazy(() => import('./pages/JlptKeysName'));
const JlptSounds = lazy(() => import('./pages/JlptSounds'));
const Espanol = lazy(() => import('./pages/Espanol'));
const EspanolName = lazy(() => import('./pages/EspanolName'));
const EspanolLast = lazy(() => import('./pages/EspanolLast'));
const EspanolGrammar = lazy(() => import('./pages/EspanolGrammar'));
const EspanolPhrases = lazy(() => import('./pages/EspanolPhrases'));
const EspanolConj = lazy(() => import('./pages/EspanolConj'));
const EspanolWordle = lazy(() => import('./pages/EspanolWordle'));
const EspanolDictee = lazy(() => import('./pages/EspanolDictee'));
const EspanolElements = lazy(() => import('./pages/EspanolElements'));
const EspanolAcentos = lazy(() => import('./pages/EspanolAcentos'));
const EspanolElementsName = lazy(() => import('./pages/EspanolElementsName'));
const EspanolConjLast = lazy(() => import('./pages/EspanolConjLast'));
const EspanolConjName = lazy(() => import('./pages/EspanolConjName'));
const QuickSort = lazy(() => import('./pages/QuickSort'));
const SixDegrees = lazy(() => import('./pages/SixDegrees'));
const Expedition = lazy(() => import('./pages/Expedition'));
const MapQuiz = lazy(() => import('./pages/MapQuiz'));
const Daily = lazy(() => import('./pages/Daily'));
const DailyHub = lazy(() => import('./pages/Daily').then((m) => ({ default: m.DailyHub })));
const SpecialistUniverse = lazy(() => import('./pages/Specialist'));
const SpecialistHub = lazy(() => import('./pages/Specialist').then((m) => ({ default: m.SpecialistHub })));
const GuessRankGame = lazy(() => import('./pages/GuessRank'));
const GuessRankHub = lazy(() => import('./pages/GuessRank').then((m) => ({ default: m.GuessRankHub })));
const WhosThat = lazy(() => import('./pages/WhosThat'));
const WhosThatHub = lazy(() => import('./pages/WhosThat').then((m) => ({ default: m.WhosThatHub })));
// The tuning dashboard, under `npm run dev` only: `import.meta.env.DEV` is false in a build, so neither the
// route nor its code ship (and its API, scripts/admin-server.ts, only exists in the dev server).
const Admin = import.meta.env.DEV ? lazy(() => import('./admin/AdminPage')) : null;
// The Test lab (rigged packs, cards, frames, titles…): dev only too.
const TestLab = import.meta.env.DEV ? lazy(() => import('./admin/TestLab')) : null;

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="daily" element={<DailyHub />} />
        <Route path="daily/:domain" element={<Daily />} />
        <Route path="daily/:domain/:date" element={<Daily />} />
        <Route path="play" element={<FreePlay />} />
        <Route path="archive" element={<Archive />} />
        <Route path="boss" element={<BossSelect />} />
        <Route path="boss/:id" element={<BossBattle />} />
        <Route path="whos-that" element={<WhosThatHub />} />
        <Route path="whos-that/:key" element={<WhosThat />} />
        <Route path="specialist" element={<SpecialistHub />} />
        <Route path="specialist/:universe" element={<SpecialistUniverse />} />
        <Route path="specialist/:universe/:date" element={<SpecialistUniverse />} />
        <Route path="rank" element={<GuessRankHub />} />
        <Route path="rank/:game" element={<GuessRankGame />} />
        <Route path="rank/:game/:date" element={<GuessRankGame />} />
        <Route path="games" element={<GamesHub />} />
        <Route path="higher-lower" element={<HigherLower />} />
        <Route path="higher-lower/:deck" element={<HigherLower />} />
        <Route path="jlpt" element={<Jlpt />} />
        <Route path="jlpt-last/:level/:kind" element={<ToTheLast />} />
        <Route path="jlpt-elements" element={<JlptElements />} />
        <Route path="jlpt-elements/name" element={<JlptElementsName />} />
        <Route path="jlpt-phrases/:theme" element={<JlptPhrases />} />
        <Route path="jlpt-keys/:board" element={<JlptKeys />} />
        <Route path="jlpt-keys/:board/name" element={<JlptKeysName />} />
        <Route path="jlpt-sounds" element={<JlptSounds />} />
        <Route path="jlpt/:deck" element={<Jlpt />} />
        <Route path="jlpt/list/:level" element={<Jlpt />} />
        <Route path="jlpt/books/:id" element={<JlptBook />} />
        <Route path="jlpt/grammar" element={<JlptAllGrammar />} />
        <Route path="espagnol" element={<Espanol />} />
        <Route path="espagnol/liste/:level" element={<Espanol />} />
        <Route path="espagnol/nomme/:list" element={<EspanolName />} />
        <Route path="espagnol/dernier/:list" element={<EspanolLast />} />
        <Route path="espagnol/grammaire" element={<EspanolGrammar />} />
        <Route path="espagnol/grammaire/:level" element={<EspanolGrammar />} />
        <Route path="espagnol/trous/:level" element={<EspanolGrammar mode="fill" />} />
        <Route path="espagnol/wordle" element={<EspanolWordle />} />
        <Route path="espagnol/dictee/:level" element={<EspanolDictee />} />
        <Route path="espagnol/accents/:level" element={<EspanolAcentos />} />
        <Route path="espagnol/elements" element={<EspanolElements />} />
        <Route path="espagnol/elements/nomme" element={<EspanolElementsName />} />
        <Route path="espagnol/conjugaison" element={<EspanolConj />} />
        <Route path="espagnol/conjugaison/dernier/:board" element={<EspanolConjLast />} />
        <Route path="espagnol/conjugaison/nomme/:board" element={<EspanolConjName />} />
        <Route path="espagnol/phrases" element={<EspanolPhrases />} />
        <Route path="espagnol/phrases/:level" element={<EspanolPhrases />} />
        <Route path="espagnol/:deck" element={<Espanol />} />
        <Route path="name-them-all" element={<NameThemAll />} />
        <Route path="name-them-all/:list" element={<NameThemAll />} />
        <Route path="guess-the-year" element={<GuessYear />} />
        <Route path="rail-rush" element={<RailRush />} />
        <Route path="stick-fight" element={<StickFight />} />
        <Route path="memory" element={<MemoryPairs />} />
        <Route path="memory/:deck" element={<MemoryPairs />} />
        <Route path="odd-one-out" element={<OddOneOut />} />
        <Route path="crossroads" element={<Crossroads />} />
        <Route path="summit" element={<Summit />} />
        <Route path="shop" element={<Shop />} />
        <Route path="casino" element={<Casino />} />
        <Route path="friends" element={<Friends />} />
        <Route path="album" element={<Album />} />
        <Route path="account" element={<Account />} />
        <Route path="trades" element={<Trades />} />
        <Route path="rarities" element={<Rarities />} />
        <Route path="voice-line" element={<Navigate to="/specialist/overwatch" replace />} />
        <Route path="who-am-i" element={<WhoAmI />} />
        <Route path="curve-clash" element={<CurveClash />} />
        <Route path="wordle" element={<FranchiseWordle />} />
        <Route path="wordle/japanese" element={<JapaneseWordle />} />
        <Route path="wordle/:set" element={<FranchiseWordle />} />
        <Route path="quick-sort" element={<QuickSort />} />
        <Route path="quick-sort/:deck" element={<QuickSort />} />
        <Route path="six-degrees" element={<SixDegrees />} />
        <Route path="expedition" element={<Expedition />} />
        <Route path="map-quiz" element={<MapQuiz />} />
        <Route path="map-quiz/:map" element={<MapQuiz />} />
        <Route path="map-quiz/:map/edit" element={<MapQuiz edit />} />
        {Admin && <Route path="admin" element={<Admin />} />}
        {TestLab && <Route path="test-lab" element={<TestLab />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
