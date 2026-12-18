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

const coverage = {
    availableCards: 0,
    publishedCards: 0,
    submittedRequests: 0,
    receivedRequests: 0,
    upcomingCards: 0,
    emptySections: 0,
    navigationChecks: 0
};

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

function headingLocator(text) {
    return By.xpath(
        `//h1[normalize-space(.)=${xpathLiteral(text)}]`
    );
}

function buttonLocator(text) {
    return By.xpath(
        `//button[normalize-space(.)=${xpathLiteral(text)}]`
    );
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

async function verifyPath(expected) {
    await driver.wait(async () => {
        const current = await driver.getCurrentUrl();

        return new URL(current).pathname === expected;
    }, WAIT, `Expected URL path: ${expected}`);
}

function parseCount(value) {
    const text = String(value).trim();

    assert.ok(
        /^\d+$/.test(text),
        `Invalid count: ${text}`
    );

    return Number(text);
}

function parseDateTime(date, time) {
    const match = String(date).trim().match(
        /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i
    );

    const timeMatch = String(time).trim().match(
        /^(\d{1,2}):(\d{2})$/
    );

    assert.ok(match, `Invalid date: ${date}`);
    assert.ok(timeMatch, `Invalid time: ${time}`);

    const months = [
        "jan", "feb", "mar", "apr",
        "may", "jun", "jul", "aug",
        "sep", "oct", "nov", "dec"
    ];

    const month = months.indexOf(
        match[2].slice(0, 3).toLowerCase()
    );

    assert.ok(month >= 0, `Invalid month: ${date}`);

    const day = Number(match[1]);
    const year = Number(match[3]);
    const hour = Number(timeMatch[1]);
    const minute = Number(timeMatch[2]);

    assert.ok(day >= 1 && day <= 31);
    assert.ok(hour >= 0 && hour <= 23);
    assert.ok(minute >= 0 && minute <= 59);

    const result = new Date(
        year, month, day, hour, minute, 0, 0
    );

    assert.strictEqual(result.getDate(), day);
    assert.strictEqual(result.getMonth(), month);

    return result;
}

async function assertNoError() {
    if (await isVisible(buttonLocator("Try Again"))) {
        assert.fail("Application displayed a Try Again error");
    }

    const elements = await driver.findElements(
        By.css(
            "main p.bg-red-50.text-red-600.rounded-lg," +
            "main div.bg-red-100.text-red-700.rounded-lg," +
            "main div.bg-red-50.border-red-200.text-red-700"
        )
    );

    for (const element of elements) {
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

    await visible(
        By.css('nav a[href="/notifications"]')
    );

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

    await visible(
        textLocator(
            `${account.type.toUpperCase()} DASHBOARD`
        )
    );

    await visible(
        By.xpath("//main//h1")
    );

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

    console.log(`PASS: ${account.label} login`);
    console.log(
        `PASS: ${account.type.toUpperCase()} DASHBOARD`
    );
}

async function openDashboard(account) {
    await driver.get(
        `${BASE_URL}${dashboardPath(account)}`
    );

    await waitForDashboard(account);
}

async function getProfileName(account) {
    await driver.get(`${BASE_URL}/profile`);

    await verifyPath("/profile");
    await visible(headingLocator("My Profile"));

    const name = await driver.wait(async () => {
        const input = await findVisible(
            By.name("fullName")
        );

        if (!input) return false;

        const value = await input.getAttribute("value");

        return value && value.trim()
            ? value.trim()
            : false;

    }, WAIT, "Profile name unavailable");

    await openDashboard(account);

    return name;
}

async function verifyWelcome(name) {
    const heading = await visible(
        By.xpath("//main//h1")
    );

    assert.strictEqual(
        normalize(await heading.getText()),
        normalize(`Welcome, ${name}!`)
    );

    console.log("PASS: Welcome message matches profile name");
}

async function logout() {
    await click(buttonLocator("Logout"));

    await verifyPath("/login");
    await visible(By.id("institutionalId"));
    await visible(By.id("password"));

    console.log("PASS: Logout redirects to login");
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
    await visible(headingLocator("Ride Details"));

    const ride = {
        source: await fieldValue("Starting Point"),
        destination: await fieldValue("Destination"),
        date: await fieldValue("Travel Date"),
        time: await fieldValue("Departure Time"),
        seats: await fieldValue("Available Seats")
    };

    ride.route = `${ride.source} → ${ride.destination}`;

    ride.departure = parseDateTime(
        ride.date,
        ride.time
    );

    ride.active = await isVisible(
        textLocator("Available Ride")
    );

    ride.future = ride.departure.getTime() > Date.now();

    const seats = ride.seats.match(
        /^(\d+)\s*\/\s*(\d+)$/
    );

    assert.ok(seats, "Invalid available seat format");

    ride.availableSeats = Number(seats[1]);
    ride.totalSeats = Number(seats[2]);

    console.log(`Controlled route: ${ride.route}`);
    console.log(`Departure: ${ride.date}, ${ride.time}`);
    console.log(`Available seats: ${ride.seats}`);
    console.log(`Active ride: ${ride.active}`);
    console.log(`Future departure: ${ride.future}`);

    if (!ride.future || !ride.active) {
        addBlocker(
            "Controlled ride is no longer active and future-dated"
        );
    }

    return ride;
}

// ==========================================
// DASHBOARD SECTIONS AND STATISTICS
// ==========================================

function sectionLocator(title) {
    return By.xpath(
        `//main//section[./div/h2[normalize-space(.)=${xpathLiteral(title)}]]`
    );
}

function requestSectionLocator(title) {
    return By.xpath(
        `//main//div[./div/h2[normalize-space(.)=${xpathLiteral(title)}]]`
    );
}

function statisticLocator(label) {
    return By.xpath(
        `//main//p[normalize-space(.)=${xpathLiteral(label)}]` +
        "/parent::div/following-sibling::h2[1]"
    );
}

async function statistic(label) {
    const element = await visible(
        statisticLocator(label)
    );

    return parseCount(await element.getText());
}

async function readStatistics() {
    const stats = {
        available: await statistic("Available Rides"),
        published: await statistic("My Published Rides"),
        submitted: await statistic("My Requests"),
        unread: await statistic("Unread Notifications")
    };

    console.log(
        `Available Rides: ${stats.available}`
    );

    console.log(
        `My Published Rides: ${stats.published}`
    );

    console.log(
        `My Requests: ${stats.submitted}`
    );

    console.log(
        `Unread Notifications: ${stats.unread}`
    );

    return stats;
}

async function verifyEmptyState(container, message) {
    const elements = await container.findElements(
        By.xpath(
            `.//p[normalize-space(.)=${xpathLiteral(message)}]`
        )
    );

    assert.strictEqual(
        elements.length,
        1,
        `Expected empty state: ${message}`
    );

    assert.ok(await elements[0].isDisplayed());

    coverage.emptySections++;

    console.log(`PASS: ${message}`);
}

async function getCardLink(card, label) {
    const link = await card.findElement(
        By.xpath(
            `.//a[normalize-space(.)=${xpathLiteral(label)}]`
        )
    );

    const path = new URL(
        await link.getAttribute("href")
    ).pathname;

    return { link, path };
}

function extractRideId(path) {
    const match = path.match(
        /^\/ride\/([a-f0-9]{24})$/i
    );

    assert.ok(match, `Invalid ride URL: ${path}`);

    return match[1];
}

async function verifyRouteText(text) {
    const parts = String(text).split("→");

    assert.strictEqual(
        parts.length,
        2,
        `Invalid journey: ${text}`
    );

    assert.ok(parts[0].trim(), "Source missing");
    assert.ok(parts[1].trim(), "Destination missing");
}

// ==========================================
// AVAILABLE AND PUBLISHED RIDE CARDS
// ==========================================

async function readRideCards(
    title,
    expectedCount,
    emptyMessage
) {
    const section = await visible(
        sectionLocator(title)
    );

    const cards = await section.findElements(
    By.xpath(
        ".//a[normalize-space(.)='View Details'" +
        " and starts-with(@href,'/ride/')]" +
        "/parent::div"
    )
);

console.log(
    `${title}: Expected ${expectedCount}, ` +
    `Actual cards detected ${cards.length}`
);

    assert.strictEqual(
        cards.length,
        expectedCount,
        `${title} statistic does not match card count`
    );

    if (cards.length === 0) {
        await verifyEmptyState(section, emptyMessage);
    }

    const results = [];

    for (const card of cards) {
        assert.ok(await card.isDisplayed());

        const route = (
            await card.findElement(
                By.tagName("h3")
            ).getText()
        ).trim();

        await verifyRouteText(route);

        const dateTime = await card.findElements(
            By.css("p.icon-inline span")
        );

        assert.strictEqual(
            dateTime.length,
            2,
            "Ride date or departure time missing"
        );

        const date = (
            await dateTime[0].getText()
        ).trim();

        const time = (
            await dateTime[1].getText()
        ).trim();

        const departure = parseDateTime(date, time);

        const seatElement = await card.findElement(
            By.xpath(
                ".//p[starts-with(normalize-space(.),'Available seats:')]/span"
            )
        );

        const seats = parseCount(
            await seatElement.getText()
        );

        const { path } = await getCardLink(
            card,
            "View Details"
        );

        const id = extractRideId(path);

        if (title === "Available Rides") {
            assert.ok(
                seats > 0,
                "Available ride has no remaining seats"
            );

            assert.ok(
                departure.getTime() > Date.now(),
                "Expired ride displayed as available"
            );
        }

        results.push({
            id,
            route,
            date,
            time,
            seats
        });
    }

    assert.strictEqual(
        new Set(results.map(item => item.id)).size,
        results.length,
        `${title} contains duplicate rides`
    );

    console.log(
        `PASS: ${title} statistic matches ${results.length} cards`
    );

    console.log(
        `PASS: ${title} card details`
    );

    return results;
}

// ==========================================
// SUBMITTED AND RECEIVED REQUESTS
// ==========================================

async function readRequestStatus(card) {
    const badge = await card.findElement(
        By.css("span.rounded-full")
    );

    const status = (
        await badge.getText()
    ).trim().toUpperCase();

    assert.ok(
        [
            "PENDING",
            "ACCEPTED",
            "REJECTED",
            "CANCELLED"
        ].includes(status),
        `Unexpected request status: ${status}`
    );

    return status;
}

async function readSubmittedRequests(expectedCount) {
    const section = await visible(
        requestSectionLocator("My Submitted Requests")
    );

    const cards = await section.findElements(
        By.css("div.space-y-4 > div.border-b")
    );

    assert.strictEqual(
        cards.length,
        expectedCount,
        "My Requests statistic does not match submitted cards"
    );

    if (cards.length === 0) {
        await verifyEmptyState(
            section,
            "You haven't submitted any ride requests."
        );
    }

    const results = [];

    for (const card of cards) {
        const route = (
            await card.findElement(
                By.tagName("h3")
            ).getText()
        ).trim();

        await verifyRouteText(route);

        const reference = (
            await card.findElement(
                By.xpath(
                    ".//p[starts-with(normalize-space(.),'Request #')]"
                )
            ).getText()
        ).trim();

        assert.ok(
            /^Request #[a-f0-9]{24}$/i.test(reference),
            `Invalid request reference: ${reference}`
        );

        const status = await readRequestStatus(card);

        results.push({
            route,
            reference,
            status
        });

        console.log(`Submitted: ${route} | ${status}`);
    }

    console.log(
        `PASS: My Requests statistic matches ${results.length} cards`
    );

    return results;
}

async function readReceivedRequests() {
    const section = await visible(
        requestSectionLocator("Requests Received")
    );

    const cards = await section.findElements(
        By.css("div.space-y-4 > div.border-b")
    );

    if (cards.length === 0) {
        await verifyEmptyState(
            section,
            "No ride requests received."
        );
    }

    const results = [];

    for (const card of cards) {
        const passenger = (
            await card.findElement(
                By.tagName("h3")
            ).getText()
        ).trim();

        assert.ok(passenger, "Passenger name missing");

        const route = (
            await card.findElement(
                By.tagName("p")
            ).getText()
        ).trim();

        await verifyRouteText(route);

        const status = await readRequestStatus(card);

        const { path } = await getCardLink(
            card,
            "Manage Request →"
        );

        assert.strictEqual(path, "/ride-requests");

        results.push({
            passenger,
            route,
            status
        });

        console.log(
            `Received: ${passenger} | ${route} | ${status}`
        );
    }

    console.log(
        `PASS: ${results.length} received request cards`
    );

    return results;
}

// ==========================================
// UPCOMING RIDES
// ==========================================

async function readUpcomingRides() {
    const section = await visible(
        sectionLocator("My Upcoming Rides")
    );

    const cards = await section.findElements(
        By.css("div.border-l-4")
    );

    if (cards.length === 0) {
        await verifyEmptyState(
            section,
            "You have no upcoming rides."
        );
    }

    const results = [];

    for (const card of cards) {
        const role = (
            await card.findElement(
                By.css("span.rounded-full")
            ).getText()
        ).trim();

        assert.ok(
            ["Host", "Passenger"].includes(role),
            `Unexpected upcoming ride role: ${role}`
        );

        const route = (
            await card.findElement(
                By.tagName("h3")
            ).getText()
        ).trim();

        await verifyRouteText(route);

        const dateTime = (
            await card.findElement(
                By.tagName("p")
            ).getText()
        ).trim();

        const parts = dateTime.split("·");

        assert.strictEqual(
            parts.length,
            2,
            `Invalid upcoming departure: ${dateTime}`
        );

        const date = parts[0].trim();
        const time = parts[1].trim();

        const departure = parseDateTime(date, time);

        assert.ok(
            departure.getTime() > Date.now(),
            "Past ride displayed in upcoming rides"
        );

        const { path } = await getCardLink(
            card,
            "View Ride →"
        );

        const id = extractRideId(path);

        results.push({
            id,
            role,
            route,
            date,
            time
        });

        console.log(
            `Upcoming: ${role} | ${route} | ${dateTime}`
        );
    }

    const identities = results.map(
        item => `${item.id}:${item.role}`
    );

    assert.strictEqual(
        new Set(identities).size,
        identities.length,
        "Duplicate upcoming ride entries"
    );

    console.log(
        `PASS: ${results.length} upcoming ride cards`
    );

    return results;
}

// ==========================================
// NOTIFICATION SUMMARY
// ==========================================

async function verifyNotificationSummary(expected) {
    const bell = await visible(
        By.css('nav a[href="/notifications"]')
    );

    assert.strictEqual(
        await bell.getAttribute("title"),
        "Notifications"
    );

    assert.ok(
        (await bell.findElements(By.css("svg"))).length > 0,
        "Notification icon missing"
    );

    const badges = await bell.findElements(
        By.css("span")
    );

    if (expected > 0) {
        assert.strictEqual(badges.length, 1);

        assert.strictEqual(
            parseCount(await badges[0].getText()),
            expected
        );

        assert.strictEqual(
            await bell.getAttribute("aria-label"),
            `Notifications (${expected} unread)`
        );

    } else {
        assert.strictEqual(badges.length, 0);

        assert.strictEqual(
            await bell.getAttribute("aria-label"),
            "Notifications"
        );
    }

    const summary = await visible(
        By.xpath(
            "//section[.//h2[normalize-space()='Notifications']]" +
            "//p[contains(normalize-space(.),'unread notifications')]"
        )
    );

    assert.strictEqual(
        normalize(await summary.getText()),
        normalize(
            `You have ${expected} unread notifications.`
        )
    );

    console.log(
        `PASS: Notification statistic, badge and summary = ${expected}`
    );
}

// ==========================================
// COMPLETE DASHBOARD VERIFICATION
// ==========================================

async function readDashboard(
    account,
    name,
    recordCoverage = true
) {
    await waitForDashboard(account);
    await verifyWelcome(name);

    const stats = await readStatistics();

    const available = await readRideCards(
        "Available Rides",
        stats.available,
        "No available rides at the moment."
    );

    const published = await readRideCards(
        "My Published Rides",
        stats.published,
        "You haven't published any rides yet."
    );

    const submitted = await readSubmittedRequests(
        stats.submitted
    );

    const received = await readReceivedRequests();

    const upcoming = await readUpcomingRides();

    await verifyNotificationSummary(stats.unread);

    const publishedIds = new Set(
        published.map(item => item.id)
    );

    for (const item of available) {
        assert.ok(
            !publishedIds.has(item.id),
            "User's own ride appears in available rides"
        );
    }

    for (const item of upcoming) {
        if (item.role === "Host") {
            assert.ok(
                publishedIds.has(item.id),
                "Upcoming host ride missing from published rides"
            );
        }
    }

    if (recordCoverage) {
        coverage.availableCards += available.length;
        coverage.publishedCards += published.length;
        coverage.submittedRequests += submitted.length;
        coverage.receivedRequests += received.length;
        coverage.upcomingCards += upcoming.length;
    }

    console.log(
        `PASS: ${account.label} dashboard consistency`
    );

    return {
        stats,
        available,
        published,
        submitted,
        received,
        upcoming
    };
}

// ==========================================
// CONTROLLED DATA ASSERTIONS
// ==========================================

function findControlledRide(cards) {
    return cards.filter(
        item => item.id === RIDE_ID
    );
}

function verifyControlledPublishedRide(data, ride) {
    const matches = findControlledRide(
        data.published
    );

    assert.strictEqual(
        matches.length,
        1,
        "Controlled published ride missing or duplicated"
    );

    const card = matches[0];

    assert.strictEqual(
        normalize(card.route),
        normalize(ride.route)
    );

    assert.strictEqual(
        card.seats,
        ride.availableSeats
    );

    assert.strictEqual(
        parseDateTime(card.date, card.time).getTime(),
        ride.departure.getTime()
    );

    assert.strictEqual(
        findControlledRide(data.available).length,
        0,
        "Host's own ride appears as available"
    );

    console.log(
        "PASS: Controlled published ride matches Ride Details"
    );

    console.log(
        "PASS: Host's own ride excluded from available rides"
    );
}

function verifyReceivedRequest(
    data,
    ride,
    passengerName,
    expectedStatus
) {
    const matches = data.received.filter(
        item =>
            normalize(item.passenger) ===
                normalize(passengerName) &&
            normalize(item.route) ===
                normalize(ride.route) &&
            item.status === expectedStatus
    );

    assert.strictEqual(
        matches.length,
        1,
        `Expected received request: ${expectedStatus}`
    );

    console.log(
        `PASS: Host sees passenger request as ${expectedStatus}`
    );
}

function verifySubmittedRequest(
    data,
    ride,
    expectedStatus
) {
    const matches = data.submitted.filter(
        item =>
            normalize(item.route) ===
                normalize(ride.route) &&
            item.status === expectedStatus
    );

    assert.strictEqual(
        matches.length,
        1,
        `Expected submitted request: ${expectedStatus}`
    );

    console.log(
        `PASS: Submitted request displayed as ${expectedStatus}`
    );
}

function verifyUpcomingRole(data, ride, expectedRole) {
    if (!ride.future || !ride.active) {
        return;
    }

    const matches = findControlledRide(
        data.upcoming
    );

    assert.strictEqual(
        matches.length,
        1,
        `Controlled upcoming ${expectedRole} ride missing`
    );

    assert.strictEqual(
        matches[0].role,
        expectedRole
    );

    assert.strictEqual(
        normalize(matches[0].route),
        normalize(ride.route)
    );

    assert.strictEqual(
        parseDateTime(
            matches[0].date,
            matches[0].time
        ).getTime(),
        ride.departure.getTime()
    );

    console.log(
        `PASS: Controlled upcoming ride role = ${expectedRole}`
    );
}

function verifyAvailableControlledRide(data, ride) {
    if (
        !ride.future ||
        !ride.active ||
        ride.availableSeats === 0
    ) {
        return;
    }

    const matches = findControlledRide(
        data.available
    );

    assert.strictEqual(
        matches.length,
        1,
        "Controlled available ride missing or duplicated"
    );

    assert.strictEqual(
        matches[0].seats,
        ride.availableSeats
    );

    assert.strictEqual(
        normalize(matches[0].route),
        normalize(ride.route)
    );

    console.log(
        "PASS: Controlled ride appears in available rides"
    );

    console.log(
        "PASS: Available seat count matches Ride Details"
    );
}

// ==========================================
// DASHBOARD NAVIGATION
// ==========================================

async function verifyNavigation(
    account,
    locator,
    expectedPath,
    expectedHeading,
    label
) {
    await waitForDashboard(account);

    const link = await visible(locator);

    assert.strictEqual(
        new URL(
            await link.getAttribute("href")
        ).pathname,
        expectedPath
    );

    await clickElement(link);

    await verifyPath(expectedPath);
    await visible(headingLocator(expectedHeading));
    await assertNoError();

    coverage.navigationChecks++;

    console.log(
        `PASS: ${label} → ${expectedPath}`
    );

    await openDashboard(account);
}

async function verifyNotificationNavigation(
    account,
    expectedCount,
    locator
) {
    await click(locator);

    await verifyPath("/notifications");
    await visible(headingLocator("Notifications"));
    await assertNoError();

    const countElement = await visible(
        By.xpath(
            "//main//p[contains(normalize-space(.),'unread notifications')]"
        )
    );

    const match = (
        await countElement.getText()
    ).match(/(\d+)\s+unread notifications/i);

    assert.ok(match, "Notification count missing");

    assert.strictEqual(
        Number(match[1]),
        expectedCount
    );

    coverage.navigationChecks++;

    console.log(
        "PASS: Notifications page count matches dashboard"
    );

    await click(
        By.xpath("//nav//a[normalize-space()='Dashboard']")
    );

    await waitForDashboard(account);

    console.log(
        "PASS: Notifications returns to correct dashboard"
    );
}

async function verifyRideNavigation(
    account,
    sectionTitle,
    rideId,
    label
) {
    const section = await visible(
        sectionLocator(sectionTitle)
    );

    const link = await section.findElement(
        By.css(`a[href="/ride/${rideId}"]`)
    );

    await clickElement(link);

    await verifyPath(`/ride/${rideId}`);
    await visible(headingLocator("Ride Details"));

    coverage.navigationChecks++;

    console.log(
        `PASS: ${label} opens exact ride ID`
    );

    await openDashboard(account);
}

async function verifyGeneralNavigation(account, data) {
    await verifyNavigation(
        account,
        By.xpath("//main//a[normalize-space()='Find a Ride']"),
        "/find-rides",
        "Find Your Ride",
        "Find a Ride shortcut"
    );

    await verifyNavigation(
        account,
        By.xpath("//main//a[normalize-space()='+ Create a Ride']"),
        "/create-ride",
        "Create a Ride",
        "Create a Ride shortcut"
    );

    await verifyNavigation(
        account,
        By.css('nav a[href="/profile"]'),
        "/profile",
        "My Profile",
        "My Profile shortcut"
    );

    await verifyNavigation(
        account,
        By.css('nav a[href="/my-ride-requests"]'),
        "/my-ride-requests",
        "My Ride Requests",
        "My Ride Requests shortcut"
    );

    await verifyNavigation(
        account,
        By.xpath(
            "//section[./div/h2[normalize-space()='Available Rides']]" +
            "//a[normalize-space()='View All →']"
        ),
        "/find-rides",
        "Find Your Ride",
        "Available Rides View All"
    );

    await verifyNavigation(
        account,
        By.xpath(
            "//section[./div/h2[normalize-space()='My Published Rides']]" +
            "//a[normalize-space()='View All →']"
        ),
        "/my-published-rides",
        "My Published Rides",
        "Published Rides View All"
    );

    await verifyNavigation(
        account,
        By.xpath(
            "//div[./div/h2[normalize-space()='My Submitted Requests']]" +
            "//a[normalize-space()='View All →']"
        ),
        "/my-ride-requests",
        "My Ride Requests",
        "Submitted Requests View All"
    );

    await verifyNavigation(
        account,
        By.xpath(
            "//div[./div/h2[normalize-space()='Requests Received']]" +
            "//a[normalize-space()='View All →']"
        ),
        "/ride-requests",
        "Manage Ride Requests",
        "Received Requests View All"
    );

    await verifyNotificationNavigation(
        account,
        data.stats.unread,
        By.css('nav a[href="/notifications"]')
    );

    await verifyNotificationNavigation(
        account,
        data.stats.unread,
        By.xpath(
            "//main//a[normalize-space()='View Notifications →']"
        )
    );

    if (data.available.length > 0) {
        await verifyRideNavigation(
            account,
            "Available Rides",
            data.available[0].id,
            "Available ride View Details"
        );
    }
}

// ==========================================
// REFRESH CONSISTENCY
// ==========================================

function dashboardSignature(data) {
    return {
        stats: data.stats,

        available: data.available.map(
            item => JSON.stringify(item)
        ).sort(),

        published: data.published.map(
            item => JSON.stringify(item)
        ).sort(),

        submitted: data.submitted.map(
            item => JSON.stringify(item)
        ).sort(),

        received: data.received.map(
            item => JSON.stringify(item)
        ).sort(),

        upcoming: data.upcoming.map(
            item => JSON.stringify(item)
        ).sort()
    };
}

async function verifyRefresh(account, name, before) {
    await driver.navigate().refresh();

    await waitForDashboard(account);

    const after = await readDashboard(
        account,
        name,
        false
    );

    assert.deepStrictEqual(
        dashboardSignature(after),
        dashboardSignature(before),
        "Dashboard data changed after refresh"
    );

    console.log(
        "PASS: Dashboard information persists after refresh"
    );
}

// ==========================================
// MAIN TEST SUITE
// ==========================================

describe("EcoPool - Dashboard UI Testing", function () {
    this.timeout(900000);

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
        "TC-30: Should display accurate Student and Faculty dashboard information, upcoming rides and navigation",
        async function () {

            blockers.length = 0;

            for (const key of Object.keys(coverage)) {
                coverage[key] = 0;
            }

            // ==================================
            // PHASE 1: ACCOUNT INFORMATION
            // ==================================

            console.log(
                "\n--- Phase 1: Controlled account information ---"
            );

            await login(PASSENGER_A);

            const nameA = await getProfileName(
                PASSENGER_A
            );

            console.log("Passenger A profile identified");

            await login(PASSENGER_C);

            const nameC = await getProfileName(
                PASSENGER_C
            );

            console.log("Passenger C profile identified");

            assert.notStrictEqual(
                normalize(nameA),
                normalize(nameC)
            );

            // ==================================
            // PHASE 2: HOST DASHBOARD
            // ==================================

            console.log(
                "\n--- Phase 2: Host dashboard ---"
            );

            await login(HOST);

            const hostName = await getProfileName(HOST);

            const ride = await getControlledRide();

            await openDashboard(HOST);

            const hostData = await readDashboard(
                HOST,
                hostName
            );

            verifyControlledPublishedRide(
                hostData,
                ride
            );

            verifyReceivedRequest(
                hostData,
                ride,
                nameA,
                "ACCEPTED"
            );

            verifyReceivedRequest(
                hostData,
                ride,
                nameC,
                "REJECTED"
            );

            verifyUpcomingRole(
                hostData,
                ride,
                "Host"
            );

            await verifyRideNavigation(
                HOST,
                "My Published Rides",
                RIDE_ID,
                "Published ride View Details"
            );

            if (ride.future && ride.active) {
                await verifyRideNavigation(
                    HOST,
                    "My Upcoming Rides",
                    RIDE_ID,
                    "Upcoming host View Ride"
                );
            }

            await verifyNavigation(
                HOST,
                By.xpath(
                    "//div[./div/h2[normalize-space()='Requests Received']]" +
                    "//a[normalize-space()='Manage Request →']"
                ),
                "/ride-requests",
                "Manage Ride Requests",
                "Manage Request shortcut"
            );

            await verifyGeneralNavigation(
                HOST,
                hostData
            );

            await verifyRefresh(
                HOST,
                hostName,
                hostData
            );

            await logout();

            // ==================================
            // PHASE 3: ACCEPTED PASSENGER
            // ==================================

            console.log(
                "\n--- Phase 3: Accepted passenger dashboard ---"
            );

            await login(PASSENGER_A);

            const dataA = await readDashboard(
                PASSENGER_A,
                nameA
            );

            verifySubmittedRequest(
                dataA,
                ride,
                "ACCEPTED"
            );

            verifyAvailableControlledRide(
                dataA,
                ride
            );

            verifyUpcomingRole(
                dataA,
                ride,
                "Passenger"
            );

            assert.strictEqual(
                findControlledRide(dataA.published).length,
                0,
                "Passenger sees another user's ride as own published ride"
            );

            if (ride.future && ride.active) {
                await verifyRideNavigation(
                    PASSENGER_A,
                    "My Upcoming Rides",
                    RIDE_ID,
                    "Upcoming passenger View Ride"
                );
            }

            if (
                ride.future &&
                ride.active &&
                ride.availableSeats > 0
            ) {
                await verifyRideNavigation(
                    PASSENGER_A,
                    "Available Rides",
                    RIDE_ID,
                    "Controlled available ride View Details"
                );
            }

            await verifyNotificationNavigation(
                PASSENGER_A,
                dataA.stats.unread,
                By.css('nav a[href="/notifications"]')
            );

            await verifyRefresh(
                PASSENGER_A,
                nameA,
                dataA
            );

            await logout();

            // ==================================
            // PHASE 4: REJECTED PASSENGER
            // ==================================

            console.log(
                "\n--- Phase 4: Rejected passenger dashboard ---"
            );

            await login(PASSENGER_C);

            const dataC = await readDashboard(
                PASSENGER_C,
                nameC
            );

            verifySubmittedRequest(
                dataC,
                ride,
                "REJECTED"
            );

            assert.strictEqual(
                findControlledRide(dataC.upcoming).length,
                0,
                "Rejected ride incorrectly appears in upcoming rides"
            );

            console.log(
                "PASS: Rejected controlled ride excluded from upcoming rides"
            );

            assert.strictEqual(
                findControlledRide(dataC.published).length,
                0,
                "Rejected passenger sees another user's published ride"
            );

            await verifyNotificationNavigation(
                PASSENGER_C,
                dataC.stats.unread,
                By.css('nav a[href="/notifications"]')
            );

            await verifyRefresh(
                PASSENGER_C,
                nameC,
                dataC
            );

            await logout();

            // ==================================
            // PHASE 5: FACULTY DASHBOARD
            // ==================================

            console.log(
                "\n--- Phase 5: Faculty dashboard ---"
            );

            await login(FACULTY);

            const facultyName = await getProfileName(
                FACULTY
            );

            const facultyData = await readDashboard(
                FACULTY,
                facultyName
            );

            assert.strictEqual(
                findControlledRide(
                    facultyData.available
                ).length,
                0,
                "Student controlled ride visible in Faculty available rides"
            );

            assert.strictEqual(
                findControlledRide(
                    facultyData.published
                ).length,
                0,
                "Student controlled ride visible in Faculty published rides"
            );

            assert.strictEqual(
                findControlledRide(
                    facultyData.upcoming
                ).length,
                0,
                "Student controlled ride visible in Faculty upcoming rides"
            );

            console.log(
                "PASS: Controlled Student ride excluded from Faculty dashboard"
            );

            const studentAvailableIds = new Set([
                ...hostData.available.map(item => item.id),
                ...dataA.available.map(item => item.id),
                ...dataC.available.map(item => item.id)
            ]);

            const commonIds = facultyData.available.filter(
                item => studentAvailableIds.has(item.id)
            );

            assert.strictEqual(
                commonIds.length,
                0,
                "Student and Faculty available ride lists overlap"
            );

            console.log(
                "PASS: No common available ride IDs between communities"
            );

            await verifyGeneralNavigation(
                FACULTY,
                facultyData
            );

            await verifyRefresh(
                FACULTY,
                facultyName,
                facultyData
            );

            await logout();

            // ==================================
            // PHASE 6: FINAL RESULT
            // ==================================

            console.log(
                "\n--- Phase 6: Dashboard testing summary ---"
            );

            console.log("Accounts tested: 4");
            console.log("Communities tested: 2");

            console.log(
                `Available ride cards verified: ${coverage.availableCards}`
            );

            console.log(
                `Published ride cards verified: ${coverage.publishedCards}`
            );

            console.log(
                `Submitted request cards verified: ${coverage.submittedRequests}`
            );

            console.log(
                `Received request cards verified: ${coverage.receivedRequests}`
            );

            console.log(
                `Upcoming ride cards verified: ${coverage.upcomingCards}`
            );

            console.log(
                `Empty-state checks: ${coverage.emptySections}`
            );

            console.log(
                `Navigation checks: ${coverage.navigationChecks}`
            );

            console.log("No rides created");
            console.log("No rides edited or cancelled");
            console.log("No ride request states modified");
            console.log("No notifications marked as read or deleted");

            if (blockers.length > 0) {
                console.log("\nRemaining blocked scenarios:");

                for (const blocker of blockers) {
                    console.log(`- ${blocker}`);
                }

                this.skip();
            }

            console.log("TC-30 completed successfully");
        }
    );
});