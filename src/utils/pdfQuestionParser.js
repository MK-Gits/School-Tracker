import * as pdfjs from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseAnswerKeyFromText, parseQuestionDocument } from './questionTextParser';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const extractTextFromPdf = async (file) => {
    const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pageLines = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        let line = '';
        for (const item of content.items) {
            if (!('str' in item)) continue;
            line += `${item.str}${item.hasEOL ? '\n' : ' '}`;
        }
        pageLines.push(line);
    }

    return pageLines.join('\n');
};

export const extractQuestionsFromPdf = async (file) =>
    parseQuestionDocument(await extractTextFromPdf(file));

export const extractAnswerKeyFromPdf = async file =>
    parseAnswerKeyFromText(await extractTextFromPdf(file));
