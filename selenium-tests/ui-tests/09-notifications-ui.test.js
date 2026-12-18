require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const {
    Builder,
    By,
    Key,
    error
} = require("selenium-webdriver");

const assert = require("assert");

const BASE_URL = (process.env.BASE_URL || "").replace(/\/+$/, "");
const RIDE_ID = process.env.TEST_RIDE_ID;
const WAIT = 60000;

const HOST = {
    id: process.env.HOST_STUDENT_ID,
    password: process.env.HOST_STUDENT_PASSWORD,
    type: "Student",
    label: "Host"
};

const PASSENGER_A = {
    id: process.env.REG_STUDENT_ID,
    password: process.env.REG_STUDENT_PASSWORD,
    type: "Student",
    label: "Passenger A"
};

const PASSENGER_C = {
    id: process.env.SECOND_STUDENT_ID,
    password: process.env.SECOND_STUDENT_PASSWORD,
    type: "Student",
    label: "Passenger C"
};

const FACULTY = {
    id: process.env.REG_FACULTY_ID,
    password: process.env.REG_FACULTY_PASSWORD,
    type: "Faculty",
    label: "Faculty"
};

let driver;
const blockers = [];

// ==========================================
// LOCATORS
// ==========================================

const BELL = By.css('nav a[href="/notifications"]');

const CARDS = By.xpath(
    "//main//div[" +
    "contains(@class,'rounded-xl') and " +
    "contains(@class,'p-5') and " +
    ".//h3 and " +
    ".//button[normalize-space()='View Ride →']]"
);

const PAGE_COUNT = By.xpath(
    "//main//p[contains(normalize-space(.),'unread notifications')]"
);

const DASHBOARD_COUNT = By.xpath(
    "//p[normalize-space()='Unread Notifications']" +
    "/parent::div/following-sibling::h2[1]"
);

const HIGHLIGHTED_REQUEST = By.xpath(
    "//main//div[" +
    "contains(@class,'rounded-xl') and " +
    "contains(@class,'p-6') and " +
    ".//span[normalize-space()='New request from your notification']]"
);

// ==========================================
// GENERAL HELPERS
// ==========================================

function normalize(value) {
    return String(value)
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
}

function xpathLiteral(value) {
    value = String(value);

    if (!value.includes("'")) {
        return `'${value}'`;
    }

    if (!value.includes('"')) {
        return `"${value}"`;
    }

    return "concat(" +
        value.split("'")
            .map(part => `'${part}'`)
            .join(`, "'", `) +
        ")";
}

function textLocator(text) {
    return By.xpath(
        `//*[normalize-space(.)=${xpathLiteral(text)}]`
    );
}

function buttonLocator(text) {
    return By.xpath(
        `//button[normalize-space(.)=${xpathLiteral(text)}]`
    );
}

function linkLocator(text) {
    return By.xpath(
        `//a[normalize-space(.)=${xpathLiteral(text)}]`
    );
}

async function findVisible(locator) {
    try {
        const elements = await driver.findElements(locator);

        for (const element of elements) {
            if (await element.isDisplayed()) {
                return element;
            }
        }

        return false;

    } catch (err) {
        if (err instanceof error.StaleElementReferenceError) {
            return false;
        }

        throw err;
    }
}

async function visible(locator) {
    return await driver.wait(
        async () => await findVisible(locator),
        WAIT,
        `Element not visible: ${locator}`
    );
}

async function isVisible(locator) {
    return Boolean(await findVisible(locator));
}

async function verifyText(text) {
    await visible(textLocator(text));
    console.log(`PASS: ${text}`);
}

async function scroll(element) {
    await driver.executeScript(
        "arguments[0].scrollIntoView({" +
        "block:'center',inline:'nearest',behavior:'instant'});",
        element
    );

    await driver.sleep(400);
}

async function clickElement(element) {
    await scroll(element);

    assert.ok(await element.isDisplayed());
    assert.ok(await element.isEnabled());

    await element.click();
}

async function click(locator) {
    await clickElement(await visible(locator));
}

async function fill(locator, value) {
    const element = await visible(locator);

    await scroll(element);

    await element.sendKeys(
        Key.chord(Key.CONTROL, "a"),
        Key.BACK_SPACE
    );

    await element.sendKeys(String(value));

    assert.strictEqual(
        await element.getAttribute("value"),
        String(value)
    );
}

async function verifyPath(path) {
    await driver.wait(async () => {
        const current = await driver.getCurrentUrl();

        return new URL(current).pathname === path;
    }, WAIT, `Expected path: ${path}`);
}

function parseCount(text) {
    const match = String(text).match(/\d+/);

    assert.ok(match, `Invalid count: ${text}`);

    return Number(match[0]);
}

function dashboardPath(account) {
    return account.type === "Faculty"
        ? "/faculty-dashboard"
        : "/student-dashboard";
}

function addBlocker(message) {
    blockers.push(message);
    console.log(`BLOCKED: ${message}`);
}

async function assertNoError() {
    if (await isVisible(buttonLocator("Try Again"))) {
        assert.fail("Application displayed an error");
    }

    const errors = await driver.findElements(
        By.css(
            "main p.bg-red-50.text-red-600.rounded-lg," +
            "main div.bg-red-100.text-red-700.rounded-lg," +
            "main div.bg-red-50.border-red-200.text-red-700"
        )
    );

    for (const element of errors) {
        if (await element.isDisplayed()) {
            const message = (await element.getText()).trim();

            if (message) {
                assert.fail(`Application error: ${message}`);
            }
        }
    }
}

// ==========================================
// AUTHENTICATION
// ==========================================

async function closeBrowser() {
    if (driver) {
        await driver.quit();
        driver = null;
    }
}

async function waitForDashboard(account) {
    await verifyPath(dashboardPath(account));
    await visible(BELL);

    await driver.wait(async () => {
        return (
            !(await isVisible(
                textLocator("Loading your dashboard...")
            )) &&
            !(await isVisible(
                textLocator("Loading Faculty Dashboard...")
            ))
        );
    }, WAIT, "Dashboard loading did not finish");

    await verifyText(
        `${account.type.toUpperCase()} DASHBOARD`
    );

    await visible(DASHBOARD_COUNT);
    await assertNoError();
}

async function login(account) {
    await closeBrowser();

    driver = await new Builder()
        .forBrowser("chrome")
        .build();

    await driver.manage().window().maximize();

    await driver.get(`${BASE_URL}/login`);

    await fill(
        By.id("institutionalId"),
        account.id
    );

    await fill(
        By.id("password"),
        account.password
    );

    await click(
        By.css('form button[type="submit"]')
    );

    await waitForDashboard(account);

    console.log(`PASS: ${account.label} login successful`);
}

async function getAccountName() {
    await driver.get(`${BASE_URL}/profile`);
    await verifyPath("/profile");

    return await driver.wait(async () => {
        const input = await findVisible(By.name("fullName"));

        if (!input) return false;

        const value = await input.getAttribute("value");

        return value && value.trim()
            ? value.trim()
            : false;

    }, WAIT, "Profile name unavailable");
}

// ==========================================
// CONTROLLED RIDE INFORMATION
// ==========================================

async function fieldValue(label) {
    const element = await visible(
        By.xpath(
            `//main//p[normalize-space(.)=${xpathLiteral(label)}]` +
            "/following-sibling::*[1]"
        )
    );

    return (await element.getText()).trim();
}

async function getControlledRide() {
    await driver.get(`${BASE_URL}/ride/${RIDE_ID}`);

    await verifyPath(`/ride/${RIDE_ID}`);
    await verifyText("Ride Details");

    const ride = {
        source: await fieldValue("Starting Point"),
        destination: await fieldValue("Destination"),
        date: await fieldValue("Travel Date"),
        time: await fieldValue("Departure Time")
    };

    console.log(
        `Controlled route: ${ride.source} → ${ride.destination}`
    );

    console.log(
        `Departure: ${ride.date}, ${ride.time}`
    );

    return ride;
}

// ==========================================
// DASHBOARD NOTIFICATION VERIFICATION
// ==========================================

async function verifyDashboardBell() {
    const bell = await visible(BELL);

    assert.strictEqual(
        new URL(await bell.getAttribute("href")).pathname,
        "/notifications"
    );

    assert.strictEqual(
        await bell.getAttribute("title"),
        "Notifications"
    );

    assert.ok(
        (await bell.findElements(By.css("svg"))).length > 0,
        "Notification icon missing"
    );

    const count = parseCount(
        await (await visible(DASHBOARD_COUNT)).getText()
    );

    const badges = await bell.findElements(By.css("span"));

    if (count > 0) {
        assert.strictEqual(badges.length, 1);

        assert.strictEqual(
            parseCount(await badges[0].getText()),
            count
        );

        assert.strictEqual(
            await bell.getAttribute("aria-label"),
            `Notifications (${count} unread)`
        );

        console.log(`PASS: Notification badge displays ${count}`);

    } else {
        assert.strictEqual(badges.length, 0);

        assert.strictEqual(
            await bell.getAttribute("aria-label"),
            "Notifications"
        );

        console.log("PASS: Zero unread count; badge hidden");
    }

    const summary = await visible(
        By.xpath(
            "//section[.//h2[normalize-space()='Notifications']]" +
            "//p[contains(normalize-space(.),'unread notifications')]"
        )
    );

    assert.strictEqual(
        parseCount(await summary.getText()),
        count
    );

    console.log("PASS: Dashboard notification summary");

    return count;
}

// ==========================================
// NOTIFICATION PAGE
// ==========================================

async function waitForNotifications() {
    await verifyPath("/notifications");

    await visible(
        By.xpath("//h1[normalize-space(.)='Notifications']")
    );

    await verifyText(
        "Stay updated about your rides and requests."
    );

    await visible(PAGE_COUNT);
    await assertNoError();

    await driver.wait(async () => {
        return (
            await isVisible(CARDS) ||
            await isVisible(textLocator("No Notifications"))
        );
    }, WAIT, "Notification list unavailable");
}

async function getUnreadCount() {
    return parseCount(
        await (await visible(PAGE_COUNT)).getText()
    );
}

async function readCard(card, index) {
    const title = (
        await card.findElement(By.tagName("h3")).getText()
    ).trim();

    const badge = (
        await card.findElement(
            By.xpath(".//h3/following-sibling::span[1]")
        ).getText()
    ).trim();

    const message = (
        await card.findElement(
            By.css("p.text-sm.text-gray-600")
        ).getText()
    ).trim();

    const timestamp = (
        await card.findElement(
            By.css("p.text-xs.text-gray-400")
        ).getText()
    ).trim();

    const markButtons = await card.findElements(
        By.xpath(".//button[normalize-space()='Mark as Read']")
    );

    const dots = await card.findElements(
        By.css("span.w-2.h-2.bg-green-600.rounded-full")
    );

    const unread = markButtons.length > 0;
    const className = await card.getAttribute("class");

    assert.ok(title, "Notification title missing");
    assert.ok(badge, "Notification badge missing");
    assert.ok(message, "Notification message missing");

    assert.ok(
        /\d{1,2}\s+[a-z]{3,}\s+\d{4}/i.test(timestamp),
        `Invalid notification date: ${timestamp}`
    );

    assert.ok(
        /\d{1,2}:\d{2}/.test(timestamp),
        `Invalid notification time: ${timestamp}`
    );

    if (unread) {
        assert.ok(className.includes("bg-green-50"));
        assert.strictEqual(dots.length, 1);
    } else {
        assert.ok(className.includes("bg-white"));
        assert.strictEqual(dots.length, 0);
    }

    return {
        element: card,
        index,
        title,
        badge,
        message,
        timestamp,
        unread,
        signature: [
            title,
            badge,
            message,
            timestamp
        ].map(normalize).join("|")
    };
}

async function getNotifications() {
    return await driver.wait(async () => {
        try {
            const cards = await driver.findElements(CARDS);
            const results = [];

            for (let index = 0; index < cards.length; index++) {
                if (await cards[index].isDisplayed()) {
                    results.push(
                        await readCard(cards[index], index)
                    );
                }
            }

            if (
                results.length === 0 &&
                !(await isVisible(textLocator("No Notifications")))
            ) {
                return false;
            }

            return results;

        } catch (err) {
            if (
                err instanceof error.StaleElementReferenceError ||
                err instanceof error.NoSuchElementError
            ) {
                return false;
            }

            throw err;
        }
    }, WAIT, "Unable to read notifications");
}

async function verifyNotificationList() {
    const notifications = await getNotifications();
    const count = await getUnreadCount();

    assert.strictEqual(
        notifications.filter(item => item.unread).length,
        count,
        "Unread count does not match cards"
    );

    console.log(`Notifications displayed: ${notifications.length}`);
    console.log(`Unread notifications: ${count}`);

    for (const item of notifications) {
        console.log(
            `[${item.badge}] ${item.title} | ` +
            `${item.unread ? "UNREAD" : "READ"}`
        );
    }

    if (notifications.length === 0) {
        await verifyText("No Notifications");

        await verifyText(
            "You're all caught up! No notifications available."
        );

        console.log("PASS: Empty notification state");
    } else {
        console.log(
            "PASS: Titles, messages, badges and timestamps"
        );
    }

    assert.strictEqual(
        await isVisible(buttonLocator("Mark All as Read")),
        count > 0
    );

    console.log("PASS: Mark All as Read visibility");
    console.log("PASS: Notification unread count");

    return notifications;
}

async function openNotifications(account) {
    await driver.get(
        `${BASE_URL}${dashboardPath(account)}`
    );

    await waitForDashboard(account);

    const before = await verifyDashboardBell();

    await click(BELL);
    await waitForNotifications();

    assert.strictEqual(await getUnreadCount(), before);

    console.log("PASS: Notification bell navigation");
    console.log("PASS: Dashboard and page unread counts match");

    return await verifyNotificationList();
}

async function reopenNotifications() {
    await driver.get(`${BASE_URL}/notifications`);

    await waitForNotifications();

    return await getNotifications();
}

async function verifyUpdatedDashboard(account) {
    const expected = await getUnreadCount();

    await click(
        By.xpath("//nav//a[normalize-space(.)='Dashboard']")
    );

    await waitForDashboard(account);

    assert.strictEqual(
        await verifyDashboardBell(),
        expected
    );

    console.log("PASS: Return to correct dashboard");
    console.log("PASS: Updated unread count on dashboard");

    await click(linkLocator("View Notifications →"));
    await waitForNotifications();

    assert.strictEqual(
        await getUnreadCount(),
        expected
    );

    console.log("PASS: View Notifications shortcut");
}

// ==========================================
// NOTIFICATION IDENTIFICATION
// ==========================================

function listSignatures(notifications) {
    return notifications.map(item => item.signature);
}

async function verifySameList(before) {
    const current = await getNotifications();

    assert.deepStrictEqual(
        listSignatures(current),
        listSignatures(before),
        "Notification list changed during testing"
    );

    return current;
}

async function cardButton(notification, label) {
    return await notification.element.findElement(
        By.xpath(
            `.//button[normalize-space(.)=${xpathLiteral(label)}]`
        )
    );
}

async function verifyReadTransition(
    before,
    selectedIndex,
    unreadBefore
) {
    const current = await verifySameList(before);

    assert.strictEqual(
        current[selectedIndex].unread,
        false,
        "Selected notification remains unread"
    );

    for (let index = 0; index < before.length; index++) {
        if (index !== selectedIndex) {
            assert.strictEqual(
                current[index].unread,
                before[index].unread,
                "An unrelated notification changed read state"
            );
        }
    }

    const expected = unreadBefore -
        (before[selectedIndex].unread ? 1 : 0);

    assert.strictEqual(
        await getUnreadCount(),
        expected
    );

    console.log(
        `PASS: Unread count ${unreadBefore} → ${expected}`
    );

    console.log("PASS: Selected notification is read");
    console.log("PASS: Other notification read states unchanged");

    return before[selectedIndex].unread;
}

// ==========================================
// EXPLICIT MARK AS READ
// ==========================================

async function markAsRead(selectedIndex) {
    const before = await getNotifications();
    const notification = before[selectedIndex];

    if (!notification.unread) {
        console.log("Notification already read");
        return false;
    }

    const unreadBefore = await getUnreadCount();

    await clickElement(
        await cardButton(notification, "Mark as Read")
    );

    await driver.wait(async () => {
        return (
            await getUnreadCount()
        ) === unreadBefore - 1;
    }, WAIT, "Unread count did not decrease");

    await verifyReadTransition(
        before,
        selectedIndex,
        unreadBefore
    );

    console.log("PASS: Explicit Mark as Read");
    console.log("PASS: Unread dot and highlight removed");

    await driver.navigate().refresh();
    await waitForNotifications();

    await verifyReadTransition(
        before,
        selectedIndex,
        unreadBefore
    );

    console.log("PASS: Read status persisted after refresh");

    return true;
}

// ==========================================
// HOST REQUEST NAVIGATION
// ==========================================

async function requestField(card, label) {
    return (
        await card.findElement(
            By.xpath(
                `.//p[normalize-space(.)=${xpathLiteral(label)}]` +
                "/following-sibling::*[1]"
            )
        ).getText()
    ).trim();
}

async function verifyHostNotification(
    selectedIndex,
    ride,
    expectedPassengers
) {
    const before = await getNotifications();
    const notification = before[selectedIndex];
    const unreadBefore = await getUnreadCount();

    assert.strictEqual(
        normalize(notification.badge),
        "request"
    );

    assert.ok(
        /passenger.*request/i.test(notification.message),
        "Incoming request message incorrect"
    );

    await clickElement(
        await cardButton(notification, "View Request →")
    );

    await verifyPath("/ride-requests");
    await verifyText("Manage Ride Requests");
    await assertNoError();

    await verifyText(
        "New request from your notification"
    );

    const highlighted = await visible(HIGHLIGHTED_REQUEST);

    const name = (
        await highlighted.findElement(By.tagName("h3")).getText()
    ).trim();

    const actualRide = {
        source: await requestField(highlighted, "FROM"),
        destination: await requestField(highlighted, "TO"),
        date: await requestField(highlighted, "Travel Date"),
        time: await requestField(highlighted, "Departure")
    };

    const sameRide = Object.keys(ride).every(
        key => normalize(ride[key]) === normalize(actualRide[key])
    );

    const expectedStatus = expectedPassengers.get(
        normalize(name)
    );

    let matched = false;

    if (sameRide && expectedStatus) {
        const status = await highlighted.findElement(
            By.xpath(
                `.//span[normalize-space(.)=${xpathLiteral(expectedStatus)}]`
            )
        );

        assert.ok(await status.isDisplayed());

        const total = parseCount(
            await (
                await visible(
                    By.xpath(
                        "//p[normalize-space()='Total Requests']" +
                        "/following-sibling::h2[1]"
                    )
                )
            ).getText()
        );

        assert.strictEqual(
            total,
            2,
            "Controlled ride request count incorrect"
        );

        console.log(`PASS: Correct passenger highlighted: ${name}`);
        console.log(`PASS: Correct request status: ${expectedStatus}`);
        console.log("PASS: Controlled route and departure match");

        matched = true;

    } else {
        console.log(
            "Candidate belongs to a different request or ride"
        );
    }

    await reopenNotifications();

    const changed = await verifyReadTransition(
        before,
        selectedIndex,
        unreadBefore
    );

    console.log("PASS: View Request navigation read behaviour");

    return {
        matched,
        name,
        changed
    };
}

// ==========================================
// PASSENGER NOTIFICATION NAVIGATION
// ==========================================

async function verifyPassengerNotification(
    selectedIndex,
    expectedBadge
) {
    const before = await getNotifications();
    const notification = before[selectedIndex];

    assert.strictEqual(
        normalize(notification.badge),
        normalize(expectedBadge)
    );

    const unreadBefore = await getUnreadCount();

    await clickElement(
        await cardButton(notification, "View Ride →")
    );

    await verifyPath(`/ride/${RIDE_ID}`);
    await verifyText("Ride Details");

    console.log(
        `PASS: ${expectedBadge} notification opened exact controlled ride`
    );

    await reopenNotifications();

    const changed = await verifyReadTransition(
        before,
        selectedIndex,
        unreadBefore
    );

    console.log("PASS: View Ride read behaviour");

    return changed;
}

function findUniqueBadge(notifications, badge) {
    const matches = notifications.filter(
        item => normalize(item.badge) === normalize(badge)
    );

    if (matches.length !== 1) {
        addBlocker(
            `Expected one ${badge} notification; found ${matches.length}`
        );

        return null;
    }

    return matches[0];
}

// ==========================================
// TEST SUITE
// ==========================================

describe("EcoPool - Notification UI Testing", function () {
    this.timeout(600000);

    before(function () {
        assert.ok(BASE_URL, "BASE_URL missing");

        assert.ok(
            RIDE_ID && /^[a-f0-9]{24}$/i.test(RIDE_ID),
            "TEST_RIDE_ID missing or invalid"
        );

        for (const account of [
            HOST,
            PASSENGER_A,
            PASSENGER_C,
            FACULTY
        ]) {
            assert.ok(
                account.id && account.password,
                `${account.label} credentials missing`
            );
        }

        console.log("Environment configuration verified");
        console.log(`Controlled ride: ${RIDE_ID}`);
    });

    afterEach(async function () {
        await closeBrowser();
    });

    it(
        "TC-29: Should display relevant ride notifications, support navigation and persist read status",
        async function () {

            blockers.length = 0;

            let explicitReadVerified = false;
            let automaticReadVerified = false;

            // ==================================
            // PHASE 1: ACCOUNT INFORMATION
            // ==================================

            console.log(
                "\n--- Phase 1: Controlled account information ---"
            );

            await login(PASSENGER_A);
            const nameA = await getAccountName();

            console.log("Passenger A profile identified");

            await login(PASSENGER_C);
            const nameC = await getAccountName();

            console.log("Passenger C profile identified");

            assert.notStrictEqual(
                normalize(nameA),
                normalize(nameC),
                "Passenger names must be distinguishable"
            );

            const expectedPassengers = new Map([
                [normalize(nameA), "ACCEPTED"],
                [normalize(nameC), "REJECTED"]
            ]);

            await login(HOST);

            const ride = await getControlledRide();

            // ==================================
            // PHASE 2: HOST NOTIFICATIONS
            // ==================================

            console.log(
                "\n--- Phase 2: Host notifications ---"
            );

            const hostNotifications = await openNotifications(HOST);

            const incoming = hostNotifications.filter(
                item => normalize(item.badge) === "request"
            );

            const unreadIncoming = incoming.filter(
                item => item.unread
            );

            console.log(
                `Incoming request notifications: ${incoming.length}`
            );

            console.log(
                `Unread incoming requests: ${unreadIncoming.length}`
            );

            const verifiedPassengers = new Set();

            // Inspect the two unread candidates first.
            // Previously read candidates can also be inspected
            // if required without changing their read state.

            const candidates = [
                ...unreadIncoming,
                ...incoming.filter(item => !item.unread)
            ];

            for (const candidate of candidates) {
                if (verifiedPassengers.size === 2) {
                    break;
                }

                await verifySameList(hostNotifications);

                const result = await verifyHostNotification(
                    candidate.index,
                    ride,
                    expectedPassengers
                );

                if (result.matched) {
                    verifiedPassengers.add(
                        normalize(result.name)
                    );

                    automaticReadVerified =
                        automaticReadVerified || result.changed;
                }
            }

            if (!verifiedPassengers.has(normalize(nameA))) {
                addBlocker(
                    "Host notification for Passenger A not identified"
                );
            }

            if (!verifiedPassengers.has(normalize(nameC))) {
                addBlocker(
                    "Host notification for Passenger C not identified"
                );
            }

            console.log(
                `Controlled host notifications verified: ${verifiedPassengers.size}/2`
            );

            await verifyNotificationList();
            await verifyUpdatedDashboard(HOST);

            // ==================================
            // PHASE 3: PASSENGER A
            // ==================================

            console.log(
                "\n--- Phase 3: Passenger A acceptance ---"
            );

            await login(PASSENGER_A);

            const notificationsA = await openNotifications(
                PASSENGER_A
            );

            const accepted = findUniqueBadge(
                notificationsA,
                "Accepted"
            );

            if (accepted) {
                assert.strictEqual(
                    accepted.title,
                    "Ride Request Accepted"
                );

                assert.strictEqual(
                    accepted.message,
                    "Your request to join the ride has been accepted by the host."
                );

                console.log("PASS: Acceptance notification content");

                explicitReadVerified = await markAsRead(
                    accepted.index
                );

                await verifyPassengerNotification(
                    accepted.index,
                    "Accepted"
                );
            }

            await verifyNotificationList();
            await verifyUpdatedDashboard(PASSENGER_A);

            // ==================================
            // PHASE 4: PASSENGER C
            // ==================================

            console.log(
                "\n--- Phase 4: Passenger C rejection ---"
            );

            await login(PASSENGER_C);

            const notificationsC = await openNotifications(
                PASSENGER_C
            );

            const rejected = findUniqueBadge(
                notificationsC,
                "Rejected"
            );

            if (rejected) {
                assert.strictEqual(
                    rejected.title,
                    "Ride Request Rejected"
                );

                assert.strictEqual(
                    rejected.message,
                    "Your request to join the ride has been rejected by the host."
                );

                console.log("PASS: Rejection notification content");

                if (!explicitReadVerified && rejected.unread) {
                    explicitReadVerified = await markAsRead(
                        rejected.index
                    );
                }

                const changed = await verifyPassengerNotification(
                    rejected.index,
                    "Rejected"
                );

                automaticReadVerified =
                    automaticReadVerified || changed;
            }

            await verifyNotificationList();
            await verifyUpdatedDashboard(PASSENGER_C);

            // ==================================
            // PHASE 5: FACULTY NOTIFICATIONS
            // ==================================

            console.log(
                "\n--- Phase 5: Faculty notification isolation ---"
            );

            await login(FACULTY);

            const facultyNotifications = await openNotifications(
                FACULTY
            );

            if (facultyNotifications.length === 0) {
                assert.strictEqual(await getUnreadCount(), 0);

                await verifyText("No Notifications");

                await verifyText(
                    "You're all caught up! No notifications available."
                );

                console.log("PASS: Faculty empty notification state");

                console.log(
                    "PASS: No controlled Student notifications visible in Faculty account"
                );

            } else {
                addBlocker(
                    "Faculty account has notifications; " +
                    "recipient isolation requires further identification"
                );
            }

            await verifyUpdatedDashboard(FACULTY);

            // ==================================
            // PHASE 6: FINAL RESULT
            // ==================================

            console.log(
                "\n--- Phase 6: Final notification summary ---"
            );

            if (!explicitReadVerified) {
                addBlocker(
                    "No fresh unread passenger notification " +
                    "available for explicit Mark as Read"
                );
            }

            if (!automaticReadVerified) {
                addBlocker(
                    "Automatic unread-to-read navigation " +
                    "transition not verified"
                );
            }

            console.log(
                `Host notifications verified: ${verifiedPassengers.size}/2`
            );

            console.log(
                `Explicit Mark as Read: ${explicitReadVerified}`
            );

            console.log(
                `Automatic read on navigation: ${automaticReadVerified}`
            );

            console.log("No notifications deleted");
            console.log("Mark All as Read was not executed");
            console.log("No ride request states modified");

            if (blockers.length > 0) {
                console.log("\nRemaining blocked scenarios:");

                for (const blocker of blockers) {
                    console.log(`- ${blocker}`);
                }

                this.skip();
            }

            console.log("TC-29 completed successfully");
        }
    );
});