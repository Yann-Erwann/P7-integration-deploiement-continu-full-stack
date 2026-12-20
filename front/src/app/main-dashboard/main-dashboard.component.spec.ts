import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../config';
import { MainDashboardComponent } from './main-dashboard.component';

describe('MainDashboardComponent', () => {
  let fixture: ComponentFixture<MainDashboardComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MainDashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(MainDashboardComponent);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('keeps organizations visible when persons fail to load', fakeAsync(() => {
    fixture.detectChanges();
    flushMicrotasks();
    http.expectOne(API_BASE_URL + '/persons').flush('private data', {status: 500, statusText: 'Error'});
    http.expectOne(API_BASE_URL + '/organizations').flush({
      _embedded: { organizations: [{ id: 8, name: 'Orion' }] }
    });
    flushMicrotasks();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Unable to load persons');
    expect(page.textContent).not.toContain('private data');
    expect(page.textContent).not.toContain('No person yet');
    expect(page.querySelector('a[href="/organizations/8"]')?.textContent).toContain('Orion');
  }));

  it('distinguishes an empty collection from a failed request', fakeAsync(() => {
    fixture.detectChanges();
    flushMicrotasks();
    http.expectOne(API_BASE_URL + '/persons').flush({ _embedded: { persons: [] } });
    http.expectOne(API_BASE_URL + '/organizations').flush(null, {status: 403, statusText: 'Forbidden'});
    flushMicrotasks();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('No person yet');
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Unable to load organizations');
    expect(page.textContent).not.toContain('No organization yet');
  }));
});
