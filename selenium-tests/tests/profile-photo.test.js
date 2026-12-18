
require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until } = require("selenium-webdriver");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

describe("EcoPool Profile Photo Testing", function () {

    this.timeout(120000);

    let driver;

    const BASE_URL = process.env.BASE_URL;
    const ID = process.env.REG_STUDENT_ID;
    const PASSWORD = process.env.REG_STUDENT_PASSWORD;

    const fixtures = path.join(__dirname, "../fixtures");

    const photo1 = path.join(fixtures, "profile-photo-1.png");
    const photo2 = path.join(fixtures, "profile-photo-2.png");
    const oversizedPhoto = path.join(fixtures, "oversized-photo.png");
    const invalidFile = path.join(fixtures, "invalid-file.txt");

    const photoInput = By.css(
        "input[type='file'][accept='image/*']"
    );

    const profileImage = By.css("img[alt='Profile']");

    const uploadButton = By.css(
        "button[title='Upload profile photo']"
    );

    // Verify environment and testing files

    before(function () {

        assert.ok(BASE_URL, "BASE_URL is missing");
        assert.ok(ID, "Student test ID is missing");
        assert.ok(PASSWORD, "Student test password is missing");

        for (const file of [
            photo1,
            photo2,
            oversizedPhoto,
            invalidFile
        ]) {

            assert.ok(
                fs.existsSync(file),
                `Missing fixture: ${path.basename(file)}`
            );
        }

        assert.ok(
            fs.statSync(oversizedPhoto).size > 5 * 1024 * 1024
        );

        console.log("Testing fixtures verified");
    });

    // Helper: Locate button by text

    function button(text) {

        return By.xpath(
            `//button[normalize-space()='${text}']`
        );
    }

    // Helper: Scroll and click element

    async function clickElement(locator) {

        const element = await driver.wait(
            until.elementLocated(locator),
            15000
        );

        await driver.executeScript(
            "arguments[0].scrollIntoView({block:'center'});",
            element
        );

        await driver.wait(
            until.elementIsVisible(element),
            10000
        );

        await driver.wait(
            until.elementIsEnabled(element),
            10000
        );

        await driver.sleep(500);

        await element.click();
    }

    // Helper: Login

    async function login() {

        await driver.get(`${BASE_URL}/login`);

        await driver.wait(
            until.elementLocated(By.id("institutionalId")),
            15000
        );

        await driver.findElement(
            By.id("institutionalId")
        ).sendKeys(ID);

        await driver.findElement(
            By.id("password")
        ).sendKeys(PASSWORD);

        await clickElement(
            By.css("form button[type='submit']")
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}/student-dashboard`),
            30000
        );

        console.log("Login successful");
    }

    // Helper: Open profile page

    async function openProfile() {

        await driver.get(`${BASE_URL}/profile`);

        await driver.wait(
            until.elementLocated(uploadButton),
            20000
        );

        await driver.wait(async function () {

            const value = await driver.findElement(
                By.css("input[placeholder='Your institutional ID']")
            ).getAttribute("value");

            return value.trim().toUpperCase() ===
                ID.trim().toUpperCase();

        }, 15000);
    }

    // Helper: Select an image file

    async function selectPhoto(filePath) {

        const input = await driver.findElement(photoInput);

        await input.sendKeys(filePath);

        console.log("Selected:", path.basename(filePath));

        await driver.sleep(1000);
    }

    // Helper: Read displayed image URL

    async function getPhotoSource() {

        const images = await driver.findElements(profileImage);

        if (images.length === 0) {
            return null;
        }

        return await images[0].getAttribute("src");
    }

    // Helper: Verify image loads successfully

    async function verifyImageLoaded() {

        await driver.wait(async function () {

            return await driver.executeScript(`
                const image = document.querySelector(
                    'img[alt="Profile"]'
                );

                return Boolean(
                    image &&
                    image.complete &&
                    image.naturalWidth > 0
                );
            `);

        }, 20000);
    }

    // Helper: Verify preview

    async function verifyPreview() {

        await driver.wait(async function () {

            const source = await getPhotoSource();

            return Boolean(
                source && source.startsWith("blob:")
            );

        }, 10000);

        await verifyImageLoaded();

        console.log("Image preview displayed");
    }

    // Helper: Verify validation error

    async function verifyError(expectedMessage) {

        const error = await driver.wait(
            until.elementLocated(
                By.xpath(
                    "//form[.//input[@name='fullName']]//div[contains(@class,'text-red-700')]"
                )
            ),
            15000
        );

        await driver.wait(
            until.elementIsVisible(error),
            10000
        );

        assert.strictEqual(
            await error.getText(),
            expectedMessage
        );

        console.log("Validation:", await error.getText());
    }

    // Helper: Upload and save a profile photo

    async function uploadPhoto(filePath) {

        await selectPhoto(filePath);

        await verifyPreview();

        await clickElement(button("Save Changes"));

        const success = await driver.wait(
            until.elementLocated(
                By.xpath(
                    "//form[.//input[@name='fullName']]//div[contains(@class,'text-green-800')]"
                )
            ),
            30000
        );

        await driver.wait(
            until.elementIsVisible(success),
            10000
        );

        assert.strictEqual(
            await success.getText(),
            "Profile updated successfully!"
        );

        await driver.wait(async function () {

            const source = await getPhotoSource();

            return Boolean(
                source && source.startsWith("https://")
            );

        }, 20000);

        await verifyImageLoaded();

        const savedSource = await getPhotoSource();

        console.log("Profile photo saved successfully");

        return savedSource;
    }

    // Open fresh browser before each test

    beforeEach(async function () {

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await login();

        await openProfile();

        await driver.sleep(1500);
    });

    // PHOTO-01: Upload control

    it("PHOTO-01: Should display profile photo upload control",
        async function () {

        const upload = await driver.findElement(uploadButton);

        assert.ok(await upload.isDisplayed());
        assert.ok(await upload.isEnabled());

        const input = await driver.findElement(photoInput);

        assert.strictEqual(
            await input.getAttribute("type"),
            "file"
        );

        console.log("Profile photo upload control available");

        await driver.sleep(2000);
    });

    // PHOTO-02: Select valid PNG

    it("PHOTO-02: Should accept a valid PNG image",
        async function () {

        await selectPhoto(photo1);

        const selected = await driver.findElement(
            photoInput
        ).getAttribute("value");

        assert.ok(
            selected.endsWith("profile-photo-1.png")
        );

        await driver.wait(
            until.elementLocated(button("Save Changes")),
            10000
        );

        console.log("Valid PNG accepted");

        await driver.sleep(2000);
    });

    // PHOTO-03: Image preview

    it("PHOTO-03: Should display selected image preview",
        async function () {

        await selectPhoto(photo1);

        await verifyPreview();

        await driver.sleep(3000);
    });

    // PHOTO-04: Cancel selection

    it("PHOTO-04: Should restore original photo after cancel",
        async function () {

        const originalSource = await getPhotoSource();

        await selectPhoto(photo1);

        await verifyPreview();

        await clickElement(button("Cancel"));

        assert.strictEqual(
            await getPhotoSource(),
            originalSource
        );

        const inputValue = await driver.findElement(
            photoInput
        ).getAttribute("value");

        assert.strictEqual(inputValue, "");

        console.log("Original photo restored after cancel");

        await driver.sleep(2000);
    });

    // PHOTO-05: Unsupported file format

    it("PHOTO-05: Should reject unsupported file format",
        async function () {

        const originalSource = await getPhotoSource();

        await selectPhoto(invalidFile);

        await verifyError(
            "Please select a valid JPG, JPEG or PNG image."
        );

        assert.strictEqual(
            await getPhotoSource(),
            originalSource
        );

        await driver.sleep(3000);
    });

    // PHOTO-06: Oversized image

    
// PHOTO-06: Oversized image

it("PHOTO-06: Should reject image larger than 4 MB",
    async function () {

    const originalSource = await getPhotoSource();

    await selectPhoto(oversizedPhoto);

    await verifyError(
        "Image size should not exceed 4 MB."
    );

    assert.strictEqual(
        await getPhotoSource(),
        originalSource
    );

    console.log("Oversized image rejected successfully");

    await driver.sleep(3000);
});


    // PHOTO-07: Successful upload

    it("PHOTO-07: Should upload and save valid profile photo",
        async function () {

        await uploadPhoto(photo1);

        await driver.sleep(3000);
    });

    // PHOTO-08: Persistence after refresh

    it("PHOTO-08: Should persist profile photo after refresh",
        async function () {

        const savedSource = await uploadPhoto(photo1);

        await driver.navigate().refresh();

        await driver.wait(
            until.elementLocated(profileImage),
            20000
        );

        await verifyImageLoaded();

        assert.strictEqual(
            await getPhotoSource(),
            savedSource
        );

        console.log("Photo persisted after refresh");

        await driver.sleep(3000);
    });

    // PHOTO-09: Persistence after re-login

    it("PHOTO-09: Should persist profile photo after re-login",
        async function () {

        const savedSource = await uploadPhoto(photo1);

        await clickElement(
            By.xpath(
                "//header//button[normalize-space()='Logout']"
            )
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}/login`),
            15000
        );

        await login();

        await openProfile();

        await verifyImageLoaded();

        assert.strictEqual(
            await getPhotoSource(),
            savedSource
        );

        console.log("Photo persisted after re-login");

        await driver.sleep(3000);
    });

    // PHOTO-10: Replace existing photo

    it("PHOTO-10: Should replace existing profile photo",
        async function () {

        const firstSource = await uploadPhoto(photo1);

        await driver.sleep(1500);

        const replacementSource = await uploadPhoto(photo2);

        assert.notStrictEqual(
            replacementSource,
            firstSource
        );

        await driver.navigate().refresh();

        await driver.wait(
            until.elementLocated(profileImage),
            20000
        );

        await verifyImageLoaded();

        assert.strictEqual(
            await getPhotoSource(),
            replacementSource
        );

        console.log("Profile photo replaced successfully");

        await driver.sleep(3000);
    });



// PHOTO-11: Upload size boundary validation




it("PHOTO-11: Should reject image between 4 MB and 5 MB",
    async function () {

    const boundaryPhoto = path.join(
        fixtures,
        "boundary-photo.png"
    );

    assert.ok(fs.existsSync(boundaryPhoto));

    const size = fs.statSync(boundaryPhoto).size;

    assert.ok(size > 4 * 1024 * 1024);
    assert.ok(size < 5 * 1024 * 1024);

    console.log(
        "Boundary image size:",
        (size / (1024 * 1024)).toFixed(2),
        "MB"
    );

    const originalSource = await getPhotoSource();

    await selectPhoto(boundaryPhoto);

    await verifyError(
        "Image size should not exceed 4 MB."
    );

    assert.strictEqual(
        await getPhotoSource(),
        originalSource,
        "Existing profile photo should remain unchanged"
    );

    const inputValue = await driver.findElement(
        photoInput
    ).getAttribute("value");

    assert.strictEqual(inputValue, "");

    console.log("Boundary image rejected by frontend");
    console.log("Existing profile photo preserved");
    console.log("BUG-SEL-01 retest successful");

    await driver.sleep(3000);
});



    // Close Chrome after every test

    afterEach(async function () {

        if (driver) {

            await driver.quit();

            driver = null;
        }
    });

});
