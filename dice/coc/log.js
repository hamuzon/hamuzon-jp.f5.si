(function (global) {
    "use strict";

    const logList = document.getElementById("logList");
    const saveTxtBtn = document.getElementById("saveTxt");
    const saveJsonBtn = document.getElementById("saveJson");
    const clearLogBtn = document.getElementById("clearLog");

    const entries = [];

    function pad2(value) {
        return String(value).padStart(2, "0");
    }

    function buildFilename(extension) {
        const now = new Date();
        return "DICE-log_" +
            now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate()) + "_" +
            pad2(now.getHours()) + "-" + pad2(now.getMinutes()) + "-" + pad2(now.getSeconds()) +
            "." + extension;
    }

    function buildText() {
        const now = new Date();
        const lines = [
            "DICE LOG",
            "Exported: " + now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate()) +
                " " + pad2(now.getHours()) + ":" + pad2(now.getMinutes()) + ":" + pad2(now.getSeconds()),
            "Entries: " + entries.length,
            "----------------------------------------"
        ];

        entries.forEach(function (item) {
            lines.push("[" + item.time + "] " + item.main);
            lines.push("    " + item.sub);
        });

        return lines.join("\r\n") + "\r\n";
    }

    function buildJson() {
        return JSON.stringify({
            app: "dice",
            exportedAt: new Date().toISOString(),
            count: entries.length,
            entries: entries.map(function (item) {
                return {
                    at: item.at,
                    time: item.time,
                    result: item.main,
                    detail: item.sub
                };
            })
        }, null, 2) + "\n";
    }

    function downloadFile(filename, content, mime, withBom) {
        const parts = withBom ? ["\uFEFF", content] : [content];
        const blob = new Blob(parts, { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        global.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    function render() {
        saveTxtBtn.disabled = !entries.length;
        saveJsonBtn.disabled = !entries.length;

        if (!entries.length) {
            logList.innerHTML = '<li class="empty">まだ振っていません。</li>';
            return;
        }

        logList.innerHTML = entries.map(function (item) {
            return '<li>' +
                '<div class="log-top">' +
                    '<time>' + item.time + '</time>' +
                    '<span class="log-main">' + item.main + '</span>' +
                '</div>' +
                '<p class="log-sub">' + item.sub + '</p>' +
            '</li>';
        }).join("");
    }

    function add(entry) {
        const now = new Date();
        entry.at = now.toISOString();
        entry.time = now.toLocaleTimeString("ja-JP", { hour12: false });
        entries.unshift(entry);
        render();
    }

    function clear() {
        if (!entries.length) return;
        if (!global.confirm("ログをすべて消去しますか？")) return;
        entries.length = 0;
        render();
    }

    function save(format) {
        if (!entries.length) return;
        if (format === "json") {
            downloadFile(buildFilename("json"), buildJson(), "application/json;charset=utf-8", false);
        } else {
            downloadFile(buildFilename("txt"), buildText(), "text/plain;charset=utf-8", true);
        }
    }

    saveTxtBtn.addEventListener("click", function () { save("txt"); });
    saveJsonBtn.addEventListener("click", function () { save("json"); });
    clearLogBtn.addEventListener("click", clear);
    render();

    global.CoCLog = {
        add: add
    };
})(typeof globalThis !== "undefined" ? globalThis : this);
