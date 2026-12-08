/* 오늘의 마음 – 세 시안이 함께 쓰는 폼 동작 스크립트 */
(function () {
  "use strict";

  var form = document.querySelector("[data-mood-form]");
  if (!form) return;

  var cfg = window.MOOD_CONFIG || {};
  var MAX_REASON = 300;
  var CARE_MOODS = ["tired", "anxious", "sad"];

  var numberSelect = form.querySelector('select[name="number"]');
  var reason = form.querySelector('textarea[name="reason"]');
  var counter = form.querySelector("[data-counter]");
  var errorBox = form.querySelector("[data-error]");
  var submitBtn = form.querySelector('[type="submit"]');
  var submitText = submitBtn ? submitBtn.innerHTML : "";
  var done = document.querySelector("[data-done]");

  // 번호 1~32 채우기
  if (numberSelect && numberSelect.options.length <= 1) {
    for (var i = 1; i <= 32; i++) {
      var opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = i + "번";
      numberSelect.appendChild(opt);
    }
  }

  // 글자 수
  function updateCounter() {
    if (counter && reason) counter.textContent = reason.value.length + " / " + MAX_REASON;
  }
  if (reason) {
    reason.setAttribute("maxlength", String(MAX_REASON));
    reason.addEventListener("input", updateCounter);
    updateCounter();
  }

  // 기분 선택 시 페이지에 상태 표시 (시안별 배경 변화용)
  form.addEventListener("change", function (e) {
    if (e.target && e.target.name === "mood") {
      document.body.setAttribute("data-mood", e.target.value);
    }
    clearError();
  });

  function showError(msg, focusEl) {
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.hidden = false;
    }
    if (focusEl && focusEl.focus) focusEl.focus();
  }
  function clearError() {
    if (errorBox) {
      errorBox.textContent = "";
      errorBox.hidden = true;
    }
  }

  function checked(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el || null;
  }
  function fieldValue(name) {
    var radio = checked(name);
    if (radio) return radio.value;
    var el = form.elements[name];
    return el && el.value !== undefined ? String(el.value).trim() : "";
  }
  function firstOf(name) {
    return form.querySelector('[name="' + name + '"]');
  }

  function validate() {
    var rules = [
      ["grade", "학년을 골라 주세요."],
      ["classNo", "반을 골라 주세요."],
      ["number", "번호를 골라 주세요."],
      ["name", "이름을 적어 주세요."],
      ["mood", "오늘의 기분을 하나 골라 주세요."],
      ["reason", "그런 기분이 든 이유를 짧게라도 적어 주세요."]
    ];
    for (var i = 0; i < rules.length; i++) {
      if (!fieldValue(rules[i][0])) {
        showError(rules[i][1], firstOf(rules[i][0]));
        return false;
      }
    }
    if (fieldValue("name").length > 20) {
      showError("이름은 20자 안으로 적어 주세요.", firstOf("name"));
      return false;
    }
    return true;
  }

  function setBusy(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.innerHTML = busy ? "보내는 중…" : submitText;
    form.setAttribute("aria-busy", busy ? "true" : "false");
  }

  function send(payload) {
    if (!cfg.scriptUrl) {
      return new Promise(function (resolve) {
        setTimeout(function () { resolve({ ok: true, demo: true }); }, 700);
      });
    }
    return fetch(cfg.scriptUrl, {
      method: "POST",
      // text/plain 으로 보내야 Apps Script가 사전 요청(CORS preflight) 없이 받습니다.
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (!json || !json.ok) throw new Error((json && json.error) || "저장 실패");
        return json;
      });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    clearError();
    if (!validate()) return;

    var moodInput = checked("mood");
    var payload = {
      grade: fieldValue("grade"),
      classNo: fieldValue("classNo"),
      number: fieldValue("number"),
      name: fieldValue("name"),
      mood: moodInput.value,
      moodLabel: moodInput.getAttribute("data-label") || moodInput.value,
      moodEmoji: moodInput.getAttribute("data-emoji") || "",
      reason: fieldValue("reason")
    };

    setBusy(true);
    send(payload)
      .then(function (result) {
        setBusy(false);
        showDone(payload, result && result.demo);
      })
      .catch(function () {
        setBusy(false);
        showError("보내지 못했어요. 인터넷 연결을 확인한 뒤 한 번 더 눌러 주세요.");
      });
  });

  function fill(sel, text) {
    var nodes = document.querySelectorAll(sel);
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = text;
  }

  function showDone(p, demo) {
    fill("[data-done-name]", p.name);
    fill("[data-done-mood]", p.moodLabel);
    fill("[data-done-emoji]", p.moodEmoji);
    var care = document.querySelector("[data-care]");
    if (care) care.hidden = CARE_MOODS.indexOf(p.mood) === -1;
    var demoNote = document.querySelector("[data-demo-note]");
    if (demoNote) demoNote.hidden = !demo;

    document.body.classList.add("is-sent");
    if (done) {
      done.hidden = false;
      var heading = done.querySelector("h2, [tabindex]");
      if (heading) {
        heading.setAttribute("tabindex", "-1");
        setTimeout(function () { heading.focus(); }, 50);
      }
    }
  }

  var resetBtn = document.querySelector("[data-reset]");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      form.reset();
      updateCounter();
      clearError();
      document.body.classList.remove("is-sent");
      document.body.removeAttribute("data-mood");
      if (done) done.hidden = true;
      var first = form.querySelector("input, select, textarea");
      if (first) first.focus();
      window.scrollTo(0, 0);
    });
  }
})();
