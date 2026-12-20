import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { API_BASE_URL } from '../config';
import { OrganizationDetailsComponent } from './organization-details.component';

describe('OrganizationDetailsComponent', () => {
  let fixture: ComponentFixture<OrganizationDetailsComponent>;
  let http: HttpTestingController;
  let page: HTMLElement;
  let navigate: jasmine.Spy;
  const collection = API_BASE_URL + '/organizations';
  const org = { id: 8, name: 'Orion' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrganizationDetailsComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(OrganizationDetailsComponent);
    page = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  function render() {
    flushMicrotasks();
    fixture.detectChanges();
    flushMicrotasks();
    fixture.detectChanges();
  }

  function open(id: string) {
    spyOn(TestBed.inject(ActivatedRoute).snapshot.paramMap, 'get').and.returnValue(id);
    render();
  }

  function respondWithOrg(method: string, url: string) {
    http.expectOne({ method, url }).flush(org);
    flushMicrotasks();
    http.expectOne(collection + '/8/persons').flush({
      _embedded: { persons: [{ id: 7, firstName: 'Test', lastName: 'Contact' }] }
    });
    render();
  }

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('does not present a blank editor after a failed read', fakeAsync(() => {
    open('8');
    http.expectOne(collection + '/8').flush(null, {status: 404, statusText: 'Missing'});
    render();
    expect(page.querySelector('[role=alert]')).toBeTruthy();
    expect(page.querySelector('form')).toBeNull();
  }));

  it('rejects invalid route parameters before loading a record', fakeAsync(() => {
    open('8abc');
    expect(page.querySelector('form')).toBeNull();
  }));

  it('submits one valid name and opens the new organization with its members', fakeAsync(() => {
    open('new');
    const input = page.querySelector<HTMLInputElement>('input')!;
    const save = page.querySelector<HTMLButtonElement>('[type=submit]')!;
    expect(input.labels?.[0].textContent).toContain('Name');
    expect(save.disabled).toBeTrue();
    input.value = 'Orion';
    input.dispatchEvent(new Event('input'));
    render();
    save.click();
    save.click();
    render();
    expect(save.disabled).toBeTrue();
    respondWithOrg('POST', collection);
    expect(navigate).toHaveBeenCalledOnceWith(['organizations', 8]);
    expect(page.querySelector('a[href="/persons/7"]')?.textContent).toContain('Test Contact');
  }));

  it('keeps the editor after a failed update and retries the same record', fakeAsync(() => {
    open('8');
    respondWithOrg('GET', collection + '/8');
    const save = page.querySelector<HTMLButtonElement>('[type=submit]')!;
    save.click();
    flushMicrotasks();
    http.expectOne({method: 'PUT', url: collection + '/8'}).flush(null, {status: 500, statusText: 'Error'});
    render();
    expect(page.querySelector('[role=alert]')).toBeTruthy();
    save.click();
    flushMicrotasks();
    respondWithOrg('PUT', collection + '/8');
    expect(page.querySelector('[role=alert]')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  }));

  it('navigates back only after deletion is confirmed', fakeAsync(() => {
    open('8');
    respondWithOrg('GET', collection + '/8');
    page.querySelector<HTMLButtonElement>('.is-danger')!.click();
    flushMicrotasks();
    expect(navigate).not.toHaveBeenCalled();
    http.expectOne({method: 'DELETE', url: collection + '/8'}).flush(null);
    render();
    expect(navigate).toHaveBeenCalledOnceWith(['']);
  }));
});
