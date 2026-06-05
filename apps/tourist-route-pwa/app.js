"use strict";

/* ───────────────────────── 상태 ───────────────────────── */
const LS_KEY = "trp.apiKey";
const LS_STOPS = "trp.stops";
const LS_MODE = "trp.mode";

const state = {
	map: null,
	geocoder: null,
	directionsService: null,
	renderers: [], // DirectionsRenderer 모음
	markers: [], // 정류장 마커
	mode: localStorage.getItem(LS_MODE) || "WALKING",
	mapsReady: false,
};

/* ───────────────────────── DOM ───────────────────────── */
const $ = (sel) => document.querySelector(sel);
const stopsEl = $("#stops");
const sheet = $("#sheet");
const modal = $("#modal");
const summaryEl = $("#summary");
const gmapsLink = $("#openGmaps");

/* ───────────────────────── 유틸 ───────────────────────── */
let toastTimer = null;
function toast(msg, ms = 2600) {
	const el = $("#toast");
	el.textContent = msg;
	el.hidden = false;
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => (el.hidden = true), ms);
}

function fmtDistance(m) {
	return m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${Math.round(m)}m`;
}
function fmtDuration(s) {
	const min = Math.round(s / 60);
	if (min < 60) return `${min}분`;
	const h = Math.floor(min / 60);
	return `${h}시간 ${min % 60}분`;
}

/* ───────────────────────── 장소 입력 행 ───────────────────────── */
function makeStopRow(value = "") {
	const row = document.createElement("div");
	row.className = "stop";
	row.innerHTML = `
		<span class="badge"></span>
		<input type="text" placeholder="장소명 입력 (예: 경복궁)" value="" />
		<button class="row-btn move-up" title="위로" aria-label="위로">↑</button>
		<button class="row-btn move-down" title="아래로" aria-label="아래로">↓</button>
		<button class="row-btn remove" title="삭제" aria-label="삭제">✕</button>
	`;
	const input = row.querySelector("input");
	input.value = value;

	// 선택된 좌표가 입력값과 어긋나면 무효화
	input.addEventListener("input", () => {
		delete row.dataset.lat;
		delete row.dataset.lng;
		delete row.dataset.placeId;
		persistStops();
	});

	row.querySelector(".remove").addEventListener("click", () => {
		row.remove();
		if (!stopsEl.children.length) addStop();
		renumber();
		persistStops();
	});
	row.querySelector(".move-up").addEventListener("click", () => {
		const prev = row.previousElementSibling;
		if (prev) stopsEl.insertBefore(row, prev);
		renumber();
		persistStops();
	});
	row.querySelector(".move-down").addEventListener("click", () => {
		const next = row.nextElementSibling;
		if (next) stopsEl.insertBefore(next, row);
		renumber();
		persistStops();
	});

	stopsEl.appendChild(row);
	attachAutocomplete(input, row);
	renumber();
	return row;
}

function addStop(value = "") {
	const row = makeStopRow(value);
	row.querySelector("input").focus();
}

function renumber() {
	[...stopsEl.children].forEach((row, i) => {
		row.querySelector(".badge").textContent = i + 1;
	});
}

function persistStops() {
	const vals = [...stopsEl.querySelectorAll(".stop input")].map((i) => i.value.trim());
	localStorage.setItem(LS_STOPS, JSON.stringify(vals));
}

function loadStops() {
	let vals = [];
	try {
		vals = JSON.parse(localStorage.getItem(LS_STOPS) || "[]");
	} catch {}
	if (!Array.isArray(vals) || vals.length < 2) vals = ["", ""];
	stopsEl.innerHTML = "";
	vals.forEach((v) => makeStopRow(v));
	renumber();
}

/* Places 자동완성: 입력 시 추천 + 선택 시 좌표 저장 */
function attachAutocomplete(input, row) {
	if (!state.mapsReady || !window.google?.maps?.places?.Autocomplete) return;
	const ac = new google.maps.places.Autocomplete(input, {
		fields: ["geometry", "name", "place_id", "formatted_address"],
	});
	ac.addListener("place_changed", () => {
		const place = ac.getPlace();
		if (place?.geometry?.location) {
			row.dataset.lat = place.geometry.location.lat();
			row.dataset.lng = place.geometry.location.lng();
			row.dataset.placeId = place.place_id || "";
			if (place.name && !input.value) input.value = place.name;
			persistStops();
		}
	});
}

/* ───────────────────────── 좌표 찾기 ───────────────────────── */
function geocode(query) {
	return new Promise((resolve, reject) => {
		state.geocoder.geocode({ address: query }, (results, status) => {
			if (status === "OK" && results[0]) {
				const r = results[0];
				resolve({
					location: r.geometry.location,
					placeId: r.place_id,
					formatted: r.formatted_address,
				});
			} else {
				reject(new Error(`'${query}' 좌표를 찾을 수 없습니다 (${status})`));
			}
		});
	});
}

async function resolveStops() {
	const rows = [...stopsEl.children].filter((r) => r.querySelector("input").value.trim());
	const resolved = [];
	for (const row of rows) {
		const input = row.querySelector("input");
		const name = input.value.trim();
		if (row.dataset.lat && row.dataset.lng) {
			resolved.push({
				name,
				location: new google.maps.LatLng(+row.dataset.lat, +row.dataset.lng),
				placeId: row.dataset.placeId || null,
			});
		} else {
			const g = await geocode(name); // 실패 시 throw → 호출부에서 처리
			row.dataset.lat = g.location.lat();
			row.dataset.lng = g.location.lng();
			row.dataset.placeId = g.placeId || "";
			resolved.push({ name, location: g.location, placeId: g.placeId });
		}
	}
	return resolved;
}

/* ───────────────────────── 동선 그리기 ───────────────────────── */
function clearRoute() {
	state.renderers.forEach((r) => r.setMap(null));
	state.markers.forEach((m) => m.setMap(null));
	state.renderers = [];
	state.markers = [];
	summaryEl.hidden = true;
	summaryEl.innerHTML = "";
	gmapsLink.hidden = true;
}

function pinSymbol(label) {
	return {
		path: "M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z",
		fillColor: "#2563eb",
		fillOpacity: 1,
		strokeColor: "#ffffff",
		strokeWeight: 2,
		scale: 1.1,
		labelOrigin: new google.maps.Point(0, -30),
	};
}

function addMarker(stop, index) {
	const marker = new google.maps.Marker({
		position: stop.location,
		map: state.map,
		title: stop.name,
		label: { text: String(index + 1), color: "#fff", fontWeight: "700", fontSize: "13px" },
		icon: pinSymbol(),
		zIndex: 1000 - index,
	});
	const info = new google.maps.InfoWindow({
		content: `<div style="color:#111;font-weight:600;padding:2px 4px">${index + 1}. ${stop.name}</div>`,
	});
	marker.addListener("click", () => info.open(state.map, marker));
	state.markers.push(marker);
}

function routeLeg(origin, destination) {
	return new Promise((resolve, reject) => {
		state.directionsService.route(
			{
				origin,
				destination,
				travelMode: google.maps.TravelMode[state.mode],
			},
			(result, status) => {
				if (status === "OK") resolve(result);
				else reject(new Error(status));
			},
		);
	});
}

async function showRoute() {
	if (!state.mapsReady) {
		toast("지도가 아직 준비되지 않았습니다");
		return;
	}
	const btn = $("#routeBtn");
	btn.disabled = true;
	btn.textContent = "좌표 찾는 중…";

	try {
		const stops = await resolveStops();
		if (stops.length < 2) {
			toast("장소를 2개 이상 입력하세요");
			return;
		}

		clearRoute();
		stops.forEach((s, i) => addMarker(s, i));

		const bounds = new google.maps.LatLngBounds();
		stops.forEach((s) => bounds.extend(s.location));

		btn.textContent = "동선 계산 중…";
		let totalDist = 0;
		let totalTime = 0;
		const legRows = [];
		const failedLegs = [];

		for (let i = 0; i < stops.length - 1; i++) {
			try {
				const res = await routeLeg(stops[i].location, stops[i + 1].location);
				const renderer = new google.maps.DirectionsRenderer({
					map: state.map,
					directions: res,
					suppressMarkers: true,
					preserveViewport: true,
					polylineOptions: {
						strokeColor: i % 2 ? "#06b6d4" : "#2563eb",
						strokeOpacity: 0.9,
						strokeWeight: 6,
					},
				});
				state.renderers.push(renderer);
				const leg = res.routes[0].legs[0];
				totalDist += leg.distance?.value || 0;
				totalTime += leg.duration?.value || 0;
				leg.steps.forEach((st) =>
					st.path?.forEach((p) => bounds.extend(p)),
				);
				legRows.push(
					`<div class="leg"><span class="from-to">${i + 1} → ${i + 2}. ${stops[i + 1].name}</span>` +
						`<span class="metric">${fmtDistance(leg.distance.value)} · ${fmtDuration(leg.duration.value)}</span></div>`,
				);
			} catch (e) {
				failedLegs.push(`${stops[i].name} → ${stops[i + 1].name}`);
				legRows.push(
					`<div class="leg"><span class="from-to">${i + 1} → ${i + 2}. ${stops[i + 1].name}</span>` +
						`<span class="metric" style="color:var(--danger)">경로 없음</span></div>`,
				);
			}
		}

		state.map.fitBounds(bounds, { top: 90, bottom: 60, left: 40, right: 40 });

		summaryEl.innerHTML =
			`<div class="total"><span>총 거리 <b>${fmtDistance(totalDist)}</b></span>` +
			`<span>총 시간 <b>${fmtDuration(totalTime)}</b></span></div>` +
			legRows.join("");
		summaryEl.hidden = false;

		buildGmapsLink(stops);
		sheet.classList.remove("collapsed");

		if (failedLegs.length)
			toast(`일부 구간 경로를 찾지 못했습니다: ${failedLegs.length}개`);
	} catch (err) {
		toast(err.message || "동선을 계산하지 못했습니다");
	} finally {
		btn.disabled = false;
		btn.textContent = "동선 보기";
	}
}

function buildGmapsLink(stops) {
	const enc = (s) =>
		s.placeId ? `place_id:${s.placeId}` : `${s.location.lat()},${s.location.lng()}`;
	const origin = enc(stops[0]);
	const destination = enc(stops[stops.length - 1]);
	const waypoints = stops.slice(1, -1).map(enc).join("|");
	const modeMap = { WALKING: "walking", DRIVING: "driving", TRANSIT: "transit", BICYCLING: "bicycling" };
	const params = new URLSearchParams({
		api: "1",
		origin,
		destination,
		travelmode: modeMap[state.mode] || "walking",
	});
	if (waypoints) params.set("waypoints", waypoints);
	gmapsLink.href = `https://www.google.com/maps/dir/?${params.toString()}`;
	gmapsLink.hidden = false;
}

/* ───────────────────────── 지도 초기화 ───────────────────────── */
window.__initMaps = function () {
	state.map = new google.maps.Map($("#map"), {
		center: { lat: 37.5665, lng: 126.978 }, // 서울 시청
		zoom: 12,
		disableDefaultUI: true,
		zoomControl: true,
		gestureHandling: "greedy",
		clickableIcons: false,
		styles: DARK_MAP_STYLE,
	});
	state.geocoder = new google.maps.Geocoder();
	state.directionsService = new google.maps.DirectionsService();
	state.mapsReady = true;

	// 이미 그려진 입력행에 자동완성 부착
	[...stopsEl.children].forEach((row) =>
		attachAutocomplete(row.querySelector("input"), row),
	);
	toast("준비 완료! 장소를 입력하고 '동선 보기'를 누르세요", 3200);
};

function loadGoogleMaps(key) {
	if (document.getElementById("gmaps-sdk")) return;
	const s = document.createElement("script");
	s.id = "gmaps-sdk";
	s.async = true;
	s.src =
		`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}` +
		`&libraries=places,geometry&language=ko&loading=async&callback=__initMaps`;
	s.onerror = () => toast("구글맵 로드 실패: API 키와 네트워크를 확인하세요", 4000);
	document.head.appendChild(s);
}

/* ───────────────────────── API 키 모달 ───────────────────────── */
function openModal() {
	$("#apiKeyInput").value = localStorage.getItem(LS_KEY) || "";
	$("#keyError").hidden = true;
	modal.hidden = false;
}
function closeModal() {
	modal.hidden = true;
}

$("#saveKey").addEventListener("click", () => {
	const key = $("#apiKeyInput").value.trim();
	if (!key) {
		const err = $("#keyError");
		err.textContent = "API 키를 입력하세요";
		err.hidden = false;
		return;
	}
	localStorage.setItem(LS_KEY, key);
	closeModal();
	if (!state.mapsReady) {
		loadGoogleMaps(key);
	} else {
		toast("키를 저장했습니다. 변경 적용을 위해 새로고침하세요", 3500);
	}
});
$("#closeModal").addEventListener("click", closeModal);
$("#settingsBtn").addEventListener("click", openModal);

/* ───────────────────────── 이벤트 바인딩 ───────────────────────── */
$("#addStop").addEventListener("click", () => addStop());
$("#routeBtn").addEventListener("click", showRoute);
$("#clearBtn").addEventListener("click", () => {
	clearRoute();
	loadStops();
	localStorage.removeItem(LS_STOPS);
	toast("초기화했습니다");
});

document.querySelectorAll(".mode").forEach((b) =>
	b.addEventListener("click", () => {
		document.querySelectorAll(".mode").forEach((x) => x.classList.remove("active"));
		b.classList.add("active");
		state.mode = b.dataset.mode;
		localStorage.setItem(LS_MODE, state.mode);
	}),
);
// 저장된 모드 표시
document.querySelectorAll(".mode").forEach((b) => {
	b.classList.toggle("active", b.dataset.mode === state.mode);
});

/* 하단 시트 접기/펼치기 (탭 + 드래그) */
const handle = $("#sheetHandle");
handle.addEventListener("click", () => sheet.classList.toggle("collapsed"));
let dragStartY = null;
handle.addEventListener("touchstart", (e) => (dragStartY = e.touches[0].clientY), { passive: true });
handle.addEventListener(
	"touchend",
	(e) => {
		if (dragStartY == null) return;
		const dy = e.changedTouches[0].clientY - dragStartY;
		if (dy > 40) sheet.classList.add("collapsed");
		else if (dy < -40) sheet.classList.remove("collapsed");
		dragStartY = null;
	},
	{ passive: true },
);

/* ───────────────────────── 부팅 ───────────────────────── */
loadStops();

const savedKey = localStorage.getItem(LS_KEY);
if (savedKey) loadGoogleMaps(savedKey);
else openModal();

// 서비스 워커 등록 (PWA)
if ("serviceWorker" in navigator) {
	window.addEventListener("load", () => {
		navigator.serviceWorker.register("./sw.js").catch(() => {});
	});
}

/* 다크 지도 스타일 */
const DARK_MAP_STYLE = [
	{ elementType: "geometry", stylers: [{ color: "#1b2540" }] },
	{ elementType: "labels.text.stroke", stylers: [{ color: "#0b1220" }] },
	{ elementType: "labels.text.fill", stylers: [{ color: "#9aa6c4" }] },
	{ featureType: "road", elementType: "geometry", stylers: [{ color: "#283457" }] },
	{ featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#c5cde6" }] },
	{ featureType: "water", elementType: "geometry", stylers: [{ color: "#0e1730" }] },
	{ featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
	{ featureType: "transit", elementType: "geometry", stylers: [{ color: "#334066" }] },
	{ featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#15321f" }] },
];
