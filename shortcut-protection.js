(() => {
    "use strict";

    const isEditableTarget = target => {
        if (!(target instanceof Element)) return false;
        return Boolean(target.closest(
            "input, textarea, select, [contenteditable=\"true\"], [role=\"textbox\"]"
        ));
    };

    const isBlockedShortcut = event => {
        const key = String(event.key || "").toLowerCase();
        const ctrlOrMeta = event.ctrlKey || event.metaKey;

        return event.key === "F12" ||
            (ctrlOrMeta && key === "u") ||
            (ctrlOrMeta && event.shiftKey && ["i", "j", "c"].includes(key)) ||
            (ctrlOrMeta && key === "s");
    };

    document.addEventListener("contextmenu", event => {
        if (!isEditableTarget(event.target)) event.preventDefault();
    }, true);

    document.addEventListener("keydown", event => {
        if (isEditableTarget(event.target) || !isBlockedShortcut(event)) return;

        event.preventDefault();
        event.stopPropagation();
    }, true);
})();
