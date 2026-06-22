import * as pdfjsLib from "pdfjs-dist";
import { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

//type PageDirection = "next" | "previous";

class Spread
{
    private pages: number[];
    private useTwoPages: boolean = false;
    private lastPage: number = 0;

    public constructor(pages: number[], useTwoPages?: boolean, lastPage?: number)
    {
        this.pages = pages;
        this.useTwoPages = useTwoPages || false;
        this.lastPage = lastPage || 0;
    }

    /*----------------------------------------------------------------------------
      %%Function: createFromStartPage
    ----------------------------------------------------------------------------*/
    public static createFromStartPage(startPage: number, useTwoPages: boolean, lastPage: number): Spread
    {
        const pages = [startPage];
        if (useTwoPages && startPage + 1 <= lastPage)
            pages.push(startPage + 1);

        return new Spread(pages, useTwoPages, lastPage);
    }

    /*----------------------------------------------------------------------------
        %%Function: getNextSpread
    ----------------------------------------------------------------------------*/
    getNextSpread(): Spread
    {
        const startPage = this.pages[this.pages.length - 1];
        if (startPage == this.lastPage)
            return this;

        const pages = [];
        if (startPage + 1 <= this.lastPage)
            pages.push(startPage + 1);

        if (this.useTwoPages && startPage + 2 <= this.lastPage)
            pages.push(startPage + 2);

        return new Spread(pages, this.useTwoPages, this.lastPage);
    }

    /*----------------------------------------------------------------------------
        %%Function: getPreviousSpread
    ----------------------------------------------------------------------------*/
    getPreviousSpread(): Spread
    {
        const startPage = this.pages[0];

        const pages = [];

        if (this.useTwoPages && startPage - 2 >= 1)
            pages.push(startPage - 2);

        if (startPage - 1 >= 1)
            pages.push(startPage - 1);

        if (pages.length === 0)
            return this;

        return new Spread(pages, this.useTwoPages, this.lastPage);
    }

    /*----------------------------------------------------------------------------
        %%Function: pageCount
    ----------------------------------------------------------------------------*/
    public pageCount(): number
    {
        return this.pages.length;
    }

    /*----------------------------------------------------------------------------
        %%Function: getPages
    ----------------------------------------------------------------------------*/
    public getPages(): number[]
    {
        return this.pages;
    }

    /*----------------------------------------------------------------------------
        %%Function: isSameSpread
    ----------------------------------------------------------------------------*/
    isSameSpread(other: Spread): boolean
    {
        const pages1 = this.getPages();
        const pages2 = other.getPages();
        if (pages1.length !== pages2.length)
            return false;
        for (let i = 0; i < pages1.length; i++)
        {
            if (pages1[i] !== pages2[i])
                return false;
        }
        return true;
    }
}

class CanvasType
{
    static Left: number = 0;
    static Right: number = 1;
    static LeftCurl: number = 2;
    static RightCurl: number = 3;
}

class HtmlCanvas
{
    public canvas: HTMLCanvasElement;
    public context: CanvasRenderingContext2D;
    public id: string;

    constructor(canvasId: string)
    {
        this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;

        if (!this.canvas)
            throw new Error(`Element '${canvasId}' was not found.`);

        this.context = this.canvas.getContext("2d") as CanvasRenderingContext2D;

        if (!this.context)
            throw new Error(`Could not get 2D context for canvas '${canvasId}'.`);

        this.id = canvasId;
    }
}

/*----------------------------------------------------------------------------
    %%Class: AnimatedPdfViewer
----------------------------------------------------------------------------*/
export class AnimatedPdfViewer
{
    private pdf: PDFDocumentProxy | null = null;

    private readonly canvases: HtmlCanvas[] = [];

    readonly wrapper: HTMLElement;
    private readonly htmlViewport: HTMLElement;

//    private isAnimating: boolean = false;

    private pdfPageWidth = 0;
    private pdfPageHeight = 0;

    private spreadCurrent: Spread = new Spread([]);

    private populateCanvases(leftCanvasId: string, rightCanvasId: string, leftCurlId: string, rightCurlId: string)
    {
        this.canvases.push(new HtmlCanvas(leftCanvasId));
        this.canvases.push(new HtmlCanvas(rightCanvasId));
        this.canvases.push(new HtmlCanvas(leftCurlId));
        this.canvases.push(new HtmlCanvas(rightCurlId));
    }

    public constructor(leftCanvasId: string, rightCanvasId: string, leftCurlId: string, rightCurlId: string, wrapperId: string, viewportId: string)
    {
        this.populateCanvases(leftCanvasId, rightCanvasId, leftCurlId, rightCurlId);

        const wrapper = document.getElementById(wrapperId);

        if (!(wrapper instanceof HTMLElement))
            throw new Error(`Element '${wrapperId}' was not found.`);

        const viewportElement = document.getElementById(viewportId);

        if (!(viewportElement instanceof HTMLElement))
            throw new Error(`Element '${viewportId}' was not found.`);

        this.wrapper = wrapper;
        this.htmlViewport = viewportElement;

        window.addEventListener("resize", () => this.resize());
    }

    /*----------------------------------------------------------------------------
        %%Function: calculateXScaleForPagesFit

        for the given spread, calculate what the X scale has to be in order to
        fit the pages in the viewport width
    ----------------------------------------------------------------------------*/
    calculateXScaleForPagesFit(spread: Spread): number
    {
        const pageCount = spread.pageCount();

        const viewportWidth = this.htmlViewport.clientWidth;
        const gap = 24;
        const padding = 32;

        const scaleX = viewportWidth / ((this.pdfPageWidth * pageCount) + ((pageCount - 1 * gap + padding)));

        return scaleX;
    }

    calculateYScaleForPagesFit(): number
    {
        const viewportHeight = this.htmlViewport.clientHeight;

        const scaleY = viewportHeight / this.pdfPageHeight;

        return scaleY;
    }

    recalculateScaling(spread: Spread)
    {
        if (!this.pdf)
            return;

        this.displayScale = this.calculateXScaleForPagesFit(spread);
        this.displayScale = Math.min(this.displayScale, this.calculateYScaleForPagesFit());
    }


    resize()
    {
        this.recalculateScaling(this.spreadCurrent);
        this.renderSpreadAsCurrent(this.spreadCurrent);
    }

    /*----------------------------------------------------------------------------
        %%Function: getUseTwoPages

        should we use two pages based on the current viewport width and the width
        of the PDF page at the current display scale?
    ----------------------------------------------------------------------------*/
    private getUseTwoPages(): boolean
    {
        const targetDisplayScale = 1;

        if (!this.pdf)
            return false;

        const containerWidth = this.htmlViewport.clientWidth;

        const displayWidth = this.pdfPageWidth * targetDisplayScale;

        const gap = 24;
        const padding = 32;

        return containerWidth >= (displayWidth * 2) + gap + padding;
    }

    /*----------------------------------------------------------------------------
        %%Function: canRenderSpreadAsTwoPages
    ----------------------------------------------------------------------------*/
    canRenderSpreadAsTwoPages(startPage: number): boolean
    {
        if (!this.pdf)
            return false;

        return this.getUseTwoPages() && startPage + 1 <= this.pdf.numPages;
    }

    /*----------------------------------------------------------------------------
        %%Function: getPdfPageWidth

        get the width and height of the given page
    ----------------------------------------------------------------------------*/
    private async getPdfPageWidth(page: PDFPageProxy): Promise<{ width: number; height: number }>
    {
        const viewport = page.getViewport({ scale: this.renderScale });

        return { width: viewport.width, height: viewport.height };
    }

    /*----------------------------------------------------------------------------
        %%Function: renderSpreadAsCurrent

        render the current spread (one or two pages) to the canvases
    ----------------------------------------------------------------------------*/
    private async renderSpreadAsCurrent(spread: Spread): Promise<void>
    {
        if (!this.pdf)
            return;

        if (spread.pageCount() === 0)
            return;

        if (spread.pageCount() === 1)
        {
            await this.renderPageToCanvas(
                spread.getPages()[0],
                this.canvases[CanvasType.Left]);

            this.canvases[CanvasType.Right].canvas.style.display = "none";
        }
        else
        {
            // should we animate?

            if (true || spread.isSameSpread(this.spreadCurrent))
            {
                await this.renderPageToCanvas(
                    spread.getPages()[0],
                    this.canvases[CanvasType.Left]);

                this.canvases[CanvasType.Right].canvas.style.display = "block";

                await this.renderPageToCanvas(
                    spread.getPages()[1],
                    this.canvases[CanvasType.Right]);
            }
            else
            {
                // otherwise animate!
//                this.isAnimating = true;

                // render the page into the right curl

                // animate the right page
            }
        }

        this.spreadCurrent = spread;
    }

    // the renderScale is the scale at which we render the PDF page to the canvas
    // the displayScale is the scale at which we display the canvas on the screen.

    // We can use a higher renderScale to improve the quality of the rendered PDF
    // while using a lower displayScale to fit more pages on the screen.
    private renderScale = 3.0;
    private displayScale = 1.5;

    /*----------------------------------------------------------------------------
        %%Function: renderPageToCanvas

        render the given pageNumber to the given canvas using the given context
    ----------------------------------------------------------------------------*/
    private async renderPageToCanvas(
        pageNumber: number,
        canvas: HtmlCanvas): Promise<void>
    {
        if (!this.pdf)
            return;

        const page = await this.pdf.getPage(pageNumber);

        const { width, height } = await this.getPdfPageWidth(page);
        const viewport = page.getViewport({ scale: this.renderScale });

        canvas.canvas.width = width;
        canvas.canvas.height = height;

        canvas.canvas.style.width = `${(width / this.renderScale) * this.displayScale}px`;
        canvas.canvas.style.height = `${(height / this.renderScale) * this.displayScale}px`;

        await page.render(
            {
                canvasContext: canvas.context,
                viewport,
                canvas: null
            }).promise;
    }

    /*----------------------------------------------------------------------------
        %%Function: openFile

        open the given PDF file and render the first spread
    ----------------------------------------------------------------------------*/
    public async openFile(file: File): Promise<void>
    {
        const data = await file.arrayBuffer();

        this.pdf = await pdfjsLib.getDocument(
            {
                data,
            }).promise;

        const firstPage = await this.pdf.getPage(1);

        this.pdfPageWidth =
            firstPage.getViewport({ scale: 1 }).width;
        this.pdfPageHeight =
            firstPage.getViewport({ scale: 1 }).height;

        const spread = Spread.createFromStartPage(1, this.getUseTwoPages(), this.pdf.numPages);
        this.recalculateScaling(spread);

        await this.renderSpreadAsCurrent(spread);
    }

    /*----------------------------------------------------------------------------
        %%Function: openUrl
    ----------------------------------------------------------------------------*/
    public async openUrl(url: string): Promise<void>
    {
        this.pdf = await pdfjsLib.getDocument(url).promise;

        const firstPage = await this.pdf.getPage(1);

        this.pdfPageWidth =
            firstPage.getViewport({ scale: 1 }).width;
        this.pdfPageHeight =
            firstPage.getViewport({ scale: 1 }).height;

        const spread = Spread.createFromStartPage(1, this.getUseTwoPages(), this.pdf.numPages);
        this.recalculateScaling(spread);

        await this.renderSpreadAsCurrent(spread);
    }

    /*----------------------------------------------------------------------------
        %%Function: nextPage
    ----------------------------------------------------------------------------*/
    public async nextPage(): Promise<void>
    {
        if (!this.pdf)
            return;

        await this.renderSpreadAsCurrent(this.spreadCurrent.getNextSpread());
    }

    /*----------------------------------------------------------------------------
        %%Function: previousPage
    ----------------------------------------------------------------------------*/
    public async previousPage(): Promise<void>
    {
        if (!this.pdf)
            return;

        await this.renderSpreadAsCurrent(this.spreadCurrent.getPreviousSpread());
    }

    //    async goToPage(
    //        pageNumber: number,
    //        direction: PageDirection
    //    ): Promise<void>
    //    {
    //        if (!this.pdf || this.isAnimating)
    //        {
    //            return;
    //        }
    //
    //        if (pageNumber < 1 || pageNumber > this.pdf.numPages)
    //        {
    //            return;
    //        }
    //
    //        this.isAnimating = true;
    //
    //        this.wrapper.classList.add(
    //            direction === "next" ? "slide-out-left" : "slide-out-right"
    //        );
    //
    //        await this.waitForAnimation();
    //
    //        this.currentPageNumber = pageNumber;
    //        await this.renderPage(pageNumber);
    //
    //        this.wrapper.classList.remove("slide-out-left", "slide-out-right");
    //
    //        this.wrapper.classList.add(
    //            direction === "next" ? "slide-in-right" : "slide-in-left"
    //        );
    //
    //        await this.waitForAnimation();
    //
    //        this.wrapper.classList.remove("slide-in-right", "slide-in-left");
    //
    //        this.isAnimating = false;
    //    }
    //
    //    async renderPage(pageNumber: number): Promise<void>
    //    {
    //        if (!this.pdf)
    //        {
    //            return;
    //        }
    //
    //        const page = await this.pdf.getPage(pageNumber);
    //
    //        const renderScale = 3.0;
    //        const displayScale = 1.5;
    //
    //        const viewport = page.getViewport({ scale: renderScale });
    //
    //        this.canvas.width = viewport.width;
    //        this.canvas.height = viewport.height;
    //
    //        this.canvas.style.width =
    //            `${viewport.width / renderScale * displayScale}px`;
    //
    //        this.canvas.style.height =
    //            `${viewport.height / renderScale * displayScale}px`;
    //
    //        await page.render({
    //            canvasContext: this.context,
    //            viewport,
    //        }).promise;
    //    }

    waitForAnimation(wrapper: HTMLElement): Promise<void>
    {
        return new Promise(
            (resolve) =>
            {
                const computed = window.getComputedStyle(wrapper);
                const duration = computed.animationDuration;

                // No active animation, so don't wait forever.
                if (!duration || duration === "0s" || duration === "0ms")
                {
                    resolve();
                    return;
                }

                let done = false;

                const finish = () =>
                {
                    if (done)
                        return;

                    done = true;
                    wrapper.removeEventListener("animationend", onAnimationEnd);
                    window.clearTimeout(timeoutId);
                    resolve();
                };

                const onAnimationEnd = (event: AnimationEvent) =>
                {
                    if (event.target === wrapper)
                        finish();
                };

                const timeoutId = window.setTimeout(finish, 1000);

                wrapper.addEventListener("animationend", onAnimationEnd);
            });
    }
}